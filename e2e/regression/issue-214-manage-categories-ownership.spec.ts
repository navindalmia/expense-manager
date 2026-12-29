/**
 * Real E2E for Manage Categories (issue #214) against a live backend + Postgres + Expo web
 * (CI job e2e-regression). Two real users:
 *
 *   - a non-owner sees no actions on built-ins, does not see the owner's category on the
 *     screen, and gets 403 from the rename API
 *   - the owner renames their category on the screen, and the other member's picker shows it
 *
 * Prerequisites: the same as issue-214-category-shared-in-group.spec.ts.
 */
import { test, expect, type APIRequestContext, type Page } from '@playwright/test';

const HOST_EMAIL = 'test@test.com';
const PASSWORD = 'Test1234!';
const API_BASE_URL = 'http://localhost:4000/api';

interface Session {
  token: string;
  id: number;
}

function auth(session: Session): { Authorization: string } {
  return { Authorization: `Bearer ${session.token}` };
}

async function postData(
  request: APIRequestContext,
  path: string,
  data: Record<string, unknown>,
  session?: Session
) {
  const response = await request.post(`${API_BASE_URL}${path}`, {
    headers: session ? auth(session) : {},
    data,
  });
  expect(response.ok(), `POST ${path}: ${response.status()}`).toBe(true);
  return (await response.json()).data;
}

async function openManageCategories(page: Page, email: string): Promise<void> {
  await page.goto('/');
  await page.getByTestId('email-input').fill(email);
  await page.getByTestId('password-input').fill(PASSWORD);
  await page.getByTestId('submit-button').click();
  await expect(page.getByTestId('home-screen')).toBeVisible({ timeout: 15000 });
  await page.getByTestId('home-menu-button').click();
  await page.getByTestId('home-menu-categories').click();
  await expect(page.getByTestId('manage-categories-list')).toBeVisible({ timeout: 10000 });
}

test('only the owner manages a category, and a rename reaches the other member (issue #214)', async ({
  browser,
  request,
}) => {
  const runId = Date.now();
  const ownerEmail = `e2e-owner-${runId}@test.com`;
  const groupName = `E2E Manage Cat Group ${runId}`;
  const oldName = `Padel ${runId}`;
  const newName = `Tennis ${runId}`;
  const title = `Court fee ${runId}`;

  const hostLogin = await postData(request, '/auth/login', { email: HOST_EMAIL, password: PASSWORD });
  const host: Session = { token: hostLogin.token, id: hostLogin.user.id };
  const ownerSignup = await postData(request, '/auth/signup', {
    email: ownerEmail,
    password: PASSWORD,
    name: 'Category Owner',
  });
  const owner: Session = { token: ownerSignup.token, id: ownerSignup.user.id };

  const group = await postData(request, '/groups', { name: groupName, currency: 'GBP' }, host);
  await postData(request, `/groups/${group.id}/members`, { name: 'Category Owner', email: ownerEmail }, host);
  const category = await postData(request, '/categories', { label: oldName, groupId: group.id }, owner);
  await postData(
    request,
    '/expenses',
    {
      title,
      amount: 20,
      groupId: group.id,
      paidById: owner.id,
      categoryId: category.id,
      expenseDate: new Date().toISOString(),
    },
    owner
  );

  // Non-owner: API refuses, and the screen offers nothing to change.
  const refused = await request.patch(`${API_BASE_URL}/categories/${category.id}`, {
    headers: auth(host),
    data: { label: `Hijack ${runId}` },
  });
  expect(refused.status()).toBe(403);

  const hostContext = await browser.newContext();
  const hostPage = await hostContext.newPage();
  await openManageCategories(hostPage, HOST_EMAIL);
  const food = hostPage.locator('[data-testid^="manage-categories-row-"]', { hasText: 'Food' }).first();
  await expect(food).toBeVisible();
  await expect(food.locator('[data-testid^="manage-categories-edit-"]')).toHaveCount(0);
  await expect(food.locator('[data-testid^="manage-categories-disable-"]')).toHaveCount(0);
  await expect(hostPage.getByTestId(`manage-categories-row-${category.id}`)).toHaveCount(0);

  // Owner: rename on the screen.
  const ownerContext = await browser.newContext();
  const ownerPage = await ownerContext.newPage();
  await openManageCategories(ownerPage, ownerEmail);
  await ownerPage.getByTestId(`manage-categories-edit-${category.id}`).click();
  await ownerPage.getByTestId('manage-categories-rename-input').fill(newName);
  await ownerPage.getByTestId('manage-categories-rename-save-button').click();
  await expect(ownerPage.getByTestId(`manage-categories-row-${category.id}`)).toContainText(newName);

  // The other member opens the owner's expense and sees the new name.
  await hostPage.goto('/');
  await hostPage.getByText(groupName).click();
  await expect(hostPage.getByTestId('expense-list-screen')).toBeVisible({ timeout: 10000 });
  await hostPage.locator('[data-testid^="expense-title-"]', { hasText: title }).click();
  await expect(hostPage.getByTestId('edit-expense-category-picker-button')).toContainText(newName, {
    timeout: 10000,
  });
  await hostPage.getByTestId('edit-expense-category-picker-button').click();
  await expect(hostPage.getByTestId(`edit-expense-category-option-${category.id}`)).toContainText(newName);

  await ownerContext.close();
  await hostContext.close();
});

test('a disabled category stops being offered until the owner enables it again (issue #214)', async ({
  browser,
  request,
}) => {
  const runId = Date.now();
  const ownerEmail = `e2e-toggle-${runId}@test.com`;
  const signup = await postData(request, '/auth/signup', {
    email: ownerEmail,
    password: PASSWORD,
    name: 'Toggle Owner',
  });
  const owner: Session = { token: signup.token, id: signup.user.id };
  const category = await postData(request, '/categories', { label: `Squash ${runId}` }, owner);

  const offeredIds = async (): Promise<number[]> => {
    const response = await request.get(`${API_BASE_URL}/categories`, { headers: auth(owner) });
    expect(response.ok()).toBe(true);
    const body: { data: { id: number }[] } = await response.json();
    return body.data.map((c) => c.id);
  };

  const context = await browser.newContext();
  const page = await context.newPage();
  await openManageCategories(page, ownerEmail);
  const tag = page.getByTestId(`manage-categories-disabled-tag-${category.id}`);

  await page.getByTestId(`manage-categories-disable-${category.id}`).click();
  await expect(tag).toBeVisible();
  await expect.poll(offeredIds).not.toContain(category.id);

  // Leave and reopen: the disabled row is still listed, so it can be enabled.
  await page.goto('/');
  await page.getByTestId('home-menu-button').click();
  await page.getByTestId('home-menu-categories').click();
  await expect(tag).toBeVisible({ timeout: 10000 });

  await page.getByTestId(`manage-categories-enable-${category.id}`).click();
  await expect(tag).toHaveCount(0);
  await expect.poll(offeredIds).toContain(category.id);

  await context.close();
});
