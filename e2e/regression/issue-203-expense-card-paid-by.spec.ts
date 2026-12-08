/**
 * Real E2E for issue #203: each expense card on the Group Expenses screen
 * shows "Paid by <name>" at the top, "You" for the logged-in user.
 * Runs against live backend + Postgres + Expo web (see playwright.config.ts).
 */
import { test, expect } from '@playwright/test';

async function login(page: import('@playwright/test').Page) {
  await page.goto('/');
  await page.getByTestId('email-input').fill('test@test.com');
  await page.getByTestId('password-input').fill('Test1234!');
  await page.getByTestId('submit-button').click();
  await expect(page.getByTestId('home-screen')).toBeVisible({ timeout: 15000 });
}

test.describe('Expense card shows who paid (issue #203)', () => {
  test('should show "Paid by You" on an expense the logged-in user paid', async ({ page }) => {
    const groupName = `E2E PaidBy Group ${Date.now()}`;
    await login(page);

    await page.getByTestId('add-group-button').click();
    await page.getByTestId('group-name-input').fill(groupName);
    await page.getByTestId('create-button').click();
    await expect(page.getByTestId('add-member-email-input')).toBeVisible({ timeout: 10000 });
    await page.getByTestId('add-member-close-button').click();

    await expect(page.getByText(groupName)).toBeVisible({ timeout: 10000 });
    await page.getByText(groupName).click();
    await expect(page.getByTestId('expense-list-screen')).toBeVisible({ timeout: 10000 });

    await page.getByTestId('add-expense-button').click();
    await expect(page.getByTestId('edit-expense-title-input')).toBeVisible({ timeout: 10000 });
    await page.getByTestId('edit-expense-title-input').fill('Taxi');
    await page.getByTestId('edit-expense-amount-input').fill('20');
    await page.getByTestId('edit-expense-save-button').click();
    await expect(page.getByTestId('expense-list-screen')).toBeVisible({ timeout: 10000 });

    const paidBy = page.locator('[data-testid^="expense-paid-by-"]').first();
    await expect(paidBy).toHaveText('Paid by You', { timeout: 10000 });
  });
});
