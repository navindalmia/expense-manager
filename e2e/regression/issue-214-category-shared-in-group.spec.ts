/**
 * Real E2E for issue #214 (categories shared within a group) against a live
 * backend + Postgres + Expo web (CI job e2e-regression). Two real users:
 *
 *   AE1  a category the guest created and used in the group is shown on the
 *        host's edit screen (not "Select category...") and is in the host's picker
 *   AE2  a category the guest used only in ANOTHER group is not in the host's set
 *   AE3  the host creating the same name (any case/spacing) gets the guest's row
 *
 * Setup goes through the real API (signup, group, add member, category,
 * expense); the host's view is driven through the real UI.
 *
 * Prerequisites (not started by this test): Postgres migrated + seeded, backend
 * on :4000, Expo web on :8081, test@test.com / Test1234! created and
 * REQUIRE_EMAIL_VERIFICATION=false.
 */
import { test, expect, type APIRequestContext, type APIResponse, type Page } from '@playwright/test';

const HOST_EMAIL = 'test@test.com';
const PASSWORD = 'Test1234!';
const API_BASE_URL = 'http://localhost:4000/api';

interface Session {
  token: string;
  id: number;
}

interface CategoryRow {
  id: number;
  label: string;
}

function auth(session: Session): { Authorization: string } {
  return { Authorization: `Bearer ${session.token}` };
}

async function loginApi(request: APIRequestContext, email: string): Promise<Session> {
  const response = await request.post(`${API_BASE_URL}/auth/login`, { data: { email, password: PASSWORD } });
  expect(response.ok(), `login ${email}: ${response.status()}`).toBe(true);
  const body = await response.json();
  return { token: body.data.token, id: body.data.user.id };
}

async function signupGuest(request: APIRequestContext, email: string): Promise<Session> {
  const response = await request.post(`${API_BASE_URL}/auth/signup`, {
    data: { email, password: PASSWORD, name: 'Guest Padel' },
  });
  expect(response.ok(), `signup ${email}: ${response.status()}`).toBe(true);
  const body = await response.json();
  return { token: body.data.token, id: body.data.user.id };
}

async function createGroup(request: APIRequestContext, session: Session, name: string): Promise<number> {
  const response = await request.post(`${API_BASE_URL}/groups`, {
    headers: auth(session),
    data: { name, currency: 'GBP' },
  });
  expect(response.ok(), `create group: ${response.status()}`).toBe(true);
  return (await response.json()).data.id;
}

async function listCategories(request: APIRequestContext, session: Session, groupId: number): Promise<CategoryRow[]> {
  const response = await request.get(`${API_BASE_URL}/categories`, {
    headers: auth(session),
    params: { groupId },
  });
  expect(response.ok(), `list categories: ${response.status()}`).toBe(true);
  return (await response.json()).data;
}

async function createCategory(
  request: APIRequestContext,
  session: Session,
  label: string,
  groupId?: number
): Promise<CategoryRow> {
  const response = await request.post(`${API_BASE_URL}/categories`, {
    headers: auth(session),
    data: { label, ...(groupId !== undefined ? { groupId } : {}) },
  });
  expect(response.ok(), `create category: ${response.status()}`).toBe(true);
  return (await response.json()).data;
}

async function createExpense(
  request: APIRequestContext,
  session: Session,
  groupId: number,
  categoryId: number,
  title: string
): Promise<void> {
  const response = await postExpense(request, session, groupId, categoryId, title);
  expect(response.ok(), `create expense: ${response.status()}`).toBe(true);
}

/** Raw POST /expenses so a test can assert a rejection status. */
async function postExpense(
  request: APIRequestContext,
  session: Session,
  groupId: number,
  categoryId: number,
  title: string
): Promise<APIResponse> {
  return request.post(`${API_BASE_URL}/expenses`, {
    headers: auth(session),
    data: { title, amount: 20, groupId, paidById: session.id, categoryId, expenseDate: new Date().toISOString() },
  });
}

async function loginUi(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByTestId('email-input').fill(HOST_EMAIL);
  await page.getByTestId('password-input').fill(PASSWORD);
  await page.getByTestId('submit-button').click();
  await expect(page.getByTestId('home-screen')).toBeVisible({ timeout: 15000 });
}

test('a category used by another member in the group is visible, shown, and reused (issue #214)', async ({
  page,
  request,
}) => {
  const runId = Date.now();
  const guestEmail = `e2e-padel-${runId}@test.com`;
  const groupName = `E2E Shared Cat Group ${runId}`;
  const otherGroupName = `E2E Guest Only Group ${runId}`;
  const sharedName = `Padel ${runId}`;
  const privateName = `Squash ${runId}`;
  const title = `Court booking ${runId}`;

  const host = await loginApi(request, HOST_EMAIL);
  const guest = await signupGuest(request, guestEmail);

  const groupId = await createGroup(request, host, groupName);
  const addMember = await request.post(`${API_BASE_URL}/groups/${groupId}/members`, {
    headers: auth(host),
    data: { name: 'Guest Padel', email: guestEmail },
  });
  expect(addMember.ok(), `add member: ${addMember.status()}`).toBe(true);

  // Guest uses "Padel" in the shared group, and "Squash" only in a group the host is not in.
  const shared = await createCategory(request, guest, sharedName, groupId);
  await createExpense(request, guest, groupId, shared.id, title);
  const otherGroupId = await createGroup(request, guest, otherGroupName);
  const privateCategory = await createCategory(request, guest, privateName, otherGroupId);
  await createExpense(request, guest, otherGroupId, privateCategory.id, `Squash ${runId} game`);

  // AE2b (API): a category another member creates in the SAME group but never uses is
  // not in the host's set and cannot be used by the host (404, same as a disabled one).
  const unusedName = `Unused ${runId}`;
  const unused = await createCategory(request, guest, unusedName, groupId);
  expect((await listCategories(request, host, groupId)).map((c) => c.id)).not.toContain(unused.id);
  const rejected = await postExpense(request, host, groupId, unused.id, `Unused pick ${runId}`);
  expect(rejected.status()).toBe(404);

  // AE2 (API): the host's set for the shared group lacks the guest's other-group category.
  const hostSet = await listCategories(request, host, groupId);
  expect(hostSet.map((c) => c.id)).toContain(shared.id);
  expect(hostSet.map((c) => c.id)).not.toContain(privateCategory.id);

  // AE3 (API): the same name in another case and spacing returns the guest's row, nothing new.
  const again = await createCategory(request, host, `  ${sharedName.toUpperCase()} `, groupId);
  expect(again.id).toBe(shared.id);

  // AE1 (UI): the host opens the guest's expense and sees the real category and can pick it.
  await loginUi(page);
  await page.getByText(groupName).click();
  await expect(page.getByTestId('expense-list-screen')).toBeVisible({ timeout: 10000 });
  await page.locator('[data-testid^="expense-title-"]', { hasText: title }).click();
  await expect(page.getByTestId('edit-expense-category-picker-button')).toContainText(sharedName, {
    timeout: 10000,
  });
  await expect(page.getByTestId('edit-expense-category-picker-button')).not.toContainText('Select category');
  await page.getByTestId('edit-expense-category-picker-button').click();
  await expect(page.getByTestId(`edit-expense-category-option-${shared.id}`)).toBeVisible();
  await expect(page.getByTestId(`edit-expense-category-option-${privateCategory.id}`)).toHaveCount(0);
});
