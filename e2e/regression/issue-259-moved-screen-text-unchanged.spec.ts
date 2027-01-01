/**
 * Real E2E (Expo web + live backend): moving hardcoded screen text into string tables must not
 * change what the login, home and add-expense screens show.
 *
 * Prerequisites as in playwright.config.ts, plus test user test@test.com / Test1234!.
 */
import { test, expect } from '@playwright/test';

const API = process.env.API_URL ?? 'http://localhost:4000/api';

test('should show the same login, home and add-expense text', async ({ page, request }) => {
  const loginRes = await request.post(`${API}/auth/login`, { data: { email: 'test@test.com', password: 'Test1234!' } });
  expect(loginRes.ok()).toBeTruthy();
  const headers = { Authorization: `Bearer ${(await loginRes.json()).data.token}` };
  const groupRes = await request.post(`${API}/groups`, {
    headers,
    data: { name: `E2E Strings ${Date.now()}`, currency: 'GBP' },
  });
  expect(groupRes.ok()).toBeTruthy();
  const groupId = (await groupRes.json()).data.id as number;

  try {
    await page.goto('/');
    for (const text of ['Expense Manager', 'Welcome Back', 'Email', 'Password', "Don't have account?"]) {
      await expect(page.getByText(text, { exact: true })).toBeVisible();
    }
    await expect(page.getByTestId('email-input')).toHaveAttribute('placeholder', 'john@example.com');
    await page.getByText('Signup', { exact: true }).click();
    await expect(page.getByText('Full Name', { exact: true })).toBeVisible();
    await expect(page.getByTestId('submit-button')).toHaveText('Create Account');
    await page.getByText('Login', { exact: true }).click();

    await page.getByTestId('email-input').fill('test@test.com');
    await page.getByTestId('password-input').fill('Test1234!');
    await page.getByTestId('submit-button').click();
    await expect(page.getByTestId('home-screen')).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('home-screen').getByText('Expense Groups', { exact: true })).toBeVisible();

    await page.getByTestId(`group-card-${groupId}`).click();
    await page.getByTestId('empty-state-add-button').click();
    await expect(page.getByTestId('edit-expense-title-input')).toHaveAttribute('placeholder', 'e.g., Dinner');
    await expect(page.getByTestId('edit-expense-paid-by-picker-button')).toBeVisible();
    for (const text of ['When', 'Label (optional)', 'Theme (optional)', 'Split (Optional)']) {
      await expect(page.getByText(text, { exact: true })).toBeVisible();
    }
    await expect(page.getByTestId('edit-expense-category-picker-button')).toContainText('Select category...');
    await expect(page.getByTestId('edit-expense-save-button')).toHaveText('Save');
    await expect(page.getByTestId('edit-expense-cancel-button')).toHaveText('Cancel');

    await page.getByTestId('edit-expense-split-type-picker-button').click();
    await expect(page.getByTestId('edit-expense-split-type-option-EQUAL')).toHaveText('Equal - Divide equally');
    await expect(page.getByTestId('edit-expense-split-type-option-AMOUNT')).toHaveText("AMOUNT - Each person's share");
    await expect(page.getByTestId('edit-expense-split-type-option-PERCENTAGE')).toHaveText('Percentage - By percentage');
  } finally {
    const res = await request.delete(`${API}/groups/${groupId}`, { headers });
    expect(res.ok(), 'cleanup delete-group API call should succeed').toBeTruthy();
  }
});
