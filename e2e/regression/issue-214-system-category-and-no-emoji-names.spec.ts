/**
 * Real E2E for issue #214 / PR #222 against a live backend + Postgres + Expo web
 * (CI job e2e-regression):
 *
 *   - creating a category named like a built-in one (" food ") yields the built-in
 *     Food, and the picker does not list Food twice
 *   - emojis cannot be entered in category, theme or label names: the input drops
 *     them, shows a hint and saves the name without them; the API answers 400
 *
 * Prerequisites (not started by this test): Postgres migrated + seeded, backend
 * on :4000, Expo web on :8081, test@test.com / Test1234! created and
 * REQUIRE_EMAIL_VERIFICATION=false.
 */
import { test, expect, type APIRequestContext, type Page } from '@playwright/test';

const EMAIL = 'test@test.com';
const PASSWORD = 'Test1234!';
const API_BASE_URL = 'http://localhost:4000/api';
const EMOJI = '🎾';
const NO_EMOJI_MESSAGE = 'Emojis are not allowed in names.';

type Headers = { Authorization: string; 'Accept-Language': string };
type Kind = 'categories' | 'themes' | 'labels';

interface Row {
  id: number;
  code?: string;
  label?: string;
  name?: string;
}

async function loginApi(request: APIRequestContext): Promise<Headers> {
  const response = await request.post(`${API_BASE_URL}/auth/login`, { data: { email: EMAIL, password: PASSWORD } });
  expect(response.ok(), `login: ${response.status()}`).toBe(true);
  // The error text is asserted, so pin the language.
  return { Authorization: `Bearer ${(await response.json()).data.token}`, 'Accept-Language': 'en' };
}

async function createGroup(request: APIRequestContext, headers: Headers, name: string): Promise<number> {
  const response = await request.post(`${API_BASE_URL}/groups`, { headers, data: { name, currency: 'GBP' } });
  expect(response.ok(), `create group: ${response.status()}`).toBe(true);
  return (await response.json()).data.id;
}

async function list(request: APIRequestContext, headers: Headers, kind: Kind): Promise<Row[]> {
  const response = await request.get(`${API_BASE_URL}/${kind}`, { headers });
  expect(response.ok(), `list ${kind}: ${response.status()}`).toBe(true);
  return (await response.json()).data;
}

const rowName = (row: Row): string => row.label ?? row.name ?? '';

async function openAddExpense(page: Page, groupName: string): Promise<void> {
  await page.goto('/');
  await page.getByTestId('email-input').fill(EMAIL);
  await page.getByTestId('password-input').fill(PASSWORD);
  await page.getByTestId('submit-button').click();
  await expect(page.getByTestId('home-screen')).toBeVisible({ timeout: 15000 });
  await page.getByText(groupName).click();
  await expect(page.getByTestId('expense-list-screen')).toBeVisible({ timeout: 10000 });
  await page.getByTestId('add-expense-button').click();
  await expect(page.getByTestId('edit-expense-category-picker-button')).toBeVisible({ timeout: 10000 });
}

test('creating a category named like a built-in one selects the built-in, listed once (issue #214)', async ({
  page,
  request,
}) => {
  const groupName = `E2E Builtin Cat Group ${Date.now()}`;
  const headers = await loginApi(request);
  const groupId = await createGroup(request, headers, groupName);

  const before = await list(request, headers, 'categories');
  const food = before.find((c) => c.code === 'FOOD');
  expect(food, 'seeded built-in Food').toBeDefined();

  await openAddExpense(page, groupName);
  const picker = page.getByTestId('edit-expense-category-picker-button');
  // Create mode starts on "Other", so picking Food below is a real change.
  await expect(picker).toHaveText('Other');

  await picker.click();
  await page.getByTestId('edit-expense-category-add-new-button').click();
  await page.getByTestId('edit-expense-category-create-input').fill(' food ');
  const [created] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/api/categories') && r.request().method() === 'POST'),
    page.getByTestId('edit-expense-category-create-submit-button').click(),
  ]);
  expect(created.status()).toBe(200);
  expect((await created.json()).data.id).toBe(food!.id);
  await expect(picker).toHaveText(food!.label!);

  await picker.click();
  await expect(page.getByTestId(`edit-expense-category-option-${food!.id}`)).toBeVisible();
  await expect(
    page.locator('[data-testid^="edit-expense-category-option-"]').filter({ hasText: /^(✓ )?\s*food\s*$/i })
  ).toHaveCount(1);

  const after = await list(request, headers, 'categories');
  expect(after.filter((c) => rowName(c).trim().toLowerCase() === 'food').map((c) => c.id)).toEqual([food!.id]);
});

test('the category, theme and label name inputs drop emojis, say so and save without them (issue #214)', async ({
  page,
  request,
}) => {
  const runId = Date.now();
  const groupName = `E2E No Emoji Group ${runId}`;
  const headers = await loginApi(request);
  await createGroup(request, headers, groupName);
  await openAddExpense(page, groupName);

  const fields: { field: string; kind: Kind }[] = [
    { field: 'category', kind: 'categories' },
    { field: 'theme', kind: 'themes' },
    { field: 'label', kind: 'labels' },
  ];
  for (const { field, kind } of fields) {
    const typed = `Padel${field}${runId}`;
    const prefix = `edit-expense-${field}`;
    await page.getByTestId(`${prefix}-picker-button`).click();
    await page.getByTestId(`${prefix}-add-new-button`).click();
    const input = page.getByTestId(`${prefix}-create-input`);
    await input.fill(`${typed}${EMOJI}`);
    await expect(input).toHaveValue(typed);
    await expect(page.getByTestId(`${prefix}-create-input-emoji-hint`)).toHaveText(NO_EMOJI_MESSAGE);
    await page.getByTestId(`${prefix}-create-submit-button`).click();
    await expect(page.getByTestId(`${prefix}-picker-button`)).toHaveText(typed);

    const saved = (await list(request, headers, kind)).map(rowName);
    expect(saved).toContain(typed);
    expect(saved).not.toContain(`${typed}${EMOJI}`);
  }
});

test('the theme and label rename inputs drop emojis too (issue #214)', async ({ page, request }) => {
  const runId = Date.now();
  const headers = await loginApi(request);
  const fields: { field: string; kind: Kind }[] = [
    { field: 'themes', kind: 'themes' },
    { field: 'labels', kind: 'labels' },
  ];
  const ids: number[] = [];
  for (const { kind } of fields) {
    const response = await request.post(`${API_BASE_URL}/${kind}`, { headers, data: { name: `Old${kind}${runId}` } });
    expect(response.ok(), `create ${kind}: ${response.status()}`).toBe(true);
    ids.push((await response.json()).data.id);
  }

  await page.goto('/');
  await page.getByTestId('email-input').fill(EMAIL);
  await page.getByTestId('password-input').fill(PASSWORD);
  await page.getByTestId('submit-button').click();
  await expect(page.getByTestId('home-screen')).toBeVisible({ timeout: 15000 });

  for (const [index, { field, kind }] of fields.entries()) {
    const renamed = `New${kind}${runId}`;
    await page.goto('/');
    await page.getByTestId('home-menu-button').click();
    await page.getByTestId(`home-menu-${field}`).click();
    await page.getByTestId(`manage-${field}-edit-${ids[index]}`).click();
    const input = page.getByTestId(`manage-${field}-rename-input`);
    await input.fill(`${renamed}${EMOJI}`);
    await expect(input).toHaveValue(renamed);
    await expect(page.getByTestId(`manage-${field}-rename-input-emoji-hint`)).toHaveText(NO_EMOJI_MESSAGE);
    await page.getByTestId(`manage-${field}-rename-save-button`).click();
    await expect(input).toBeHidden();

    expect((await list(request, headers, kind)).find((row) => row.id === ids[index])?.name).toBe(renamed);
  }
});

test('the API rejects emojis in category, theme and label names (issue #214)', async ({ request }) => {
  const runId = Date.now();
  const headers = await loginApi(request);
  const bad = `Bad${runId}${EMOJI}`;

  for (const kind of ['categories', 'themes', 'labels'] as const) {
    const data = kind === 'categories' ? { label: bad } : { name: bad };
    const response = await request.post(`${API_BASE_URL}/${kind}`, { headers, data });
    expect(response.status(), `create ${kind}`).toBe(400);
    expect((await response.json()).error).toBe(NO_EMOJI_MESSAGE);
    expect((await list(request, headers, kind)).map(rowName)).not.toContain(bad);
  }

  for (const kind of ['themes', 'labels'] as const) {
    const original = `Keep${kind}${runId}`;
    const created = await request.post(`${API_BASE_URL}/${kind}`, { headers, data: { name: original } });
    expect(created.ok(), `create ${kind}: ${created.status()}`).toBe(true);
    const { id } = (await created.json()).data;
    const renamed = await request.patch(`${API_BASE_URL}/${kind}/${id}`, { headers, data: { name: bad } });
    expect(renamed.status(), `rename ${kind}`).toBe(400);
    expect((await renamed.json()).error).toBe(NO_EMOJI_MESSAGE);
    expect((await list(request, headers, kind)).find((row) => row.id === id)?.name).toBe(original);
  }
});
