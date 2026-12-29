/**
 * Real E2E for issue #202: a Label set on an expense can be cleared back to
 * none via the "No label" row, and the cleared state persists on reload.
 * Runs against live backend + Postgres + Expo web (CI job e2e-regression).
 */
import { test, expect, type Page } from '@playwright/test';

async function login(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByTestId('email-input').fill('test@test.com');
  await page.getByTestId('password-input').fill('Test1234!');
  await page.getByTestId('submit-button').click();
  await expect(page.getByTestId('home-screen')).toBeVisible({ timeout: 15000 });
}

test('a label can be cleared back to "No label" and stays cleared (issue #202)', async ({ page }) => {
  const runId = Date.now();
  const groupName = `E2E Label Group ${runId}`;
  const labelName = `E2E Label ${runId}`;
  const title = `Label clear ${runId}`;

  await login(page);
  await page.getByTestId('add-group-button').click();
  await page.getByTestId('group-name-input').fill(groupName);
  await page.getByTestId('create-button').click();
  await expect(page.getByTestId('add-member-email-input')).toBeVisible({ timeout: 10000 });
  await page.getByTestId('add-member-close-button').click();
  await expect(page.getByText(groupName)).toBeVisible({ timeout: 10000 });
  await page.getByText(groupName).click();
  await expect(page.getByTestId('expense-list-screen')).toBeVisible({ timeout: 10000 });

  // Create an expense with a brand new label.
  await page.getByTestId('add-expense-button').click();
  await page.getByTestId('edit-expense-title-input').fill(title);
  await page.getByTestId('edit-expense-amount-input').fill('10');
  await page.getByTestId('edit-expense-label-picker-button').click();
  await page.getByTestId('edit-expense-label-add-new-button').click();
  await page.getByTestId('edit-expense-label-create-input').fill(labelName);
  await page.getByTestId('edit-expense-label-create-submit-button').click();
  await expect(page.getByTestId('edit-expense-label-picker-button')).toContainText(labelName);
  await page.getByTestId('edit-expense-save-button').click();
  await expect(page.getByTestId('expense-list-screen')).toBeVisible({ timeout: 10000 });

  // Reopen it and clear the label.
  await page.locator('[data-testid^="expense-title-"]', { hasText: title }).click();
  await expect(page.getByTestId('edit-expense-label-picker-button')).toContainText(labelName, { timeout: 10000 });
  await page.getByTestId('edit-expense-label-picker-button').click();
  await page.getByTestId('edit-expense-label-option-0').click();
  await expect(page.getByTestId('edit-expense-label-picker-button')).toContainText('Select label...');
  await page.getByTestId('edit-expense-save-button').click();
  await expect(page.getByTestId('expense-list-screen')).toBeVisible({ timeout: 10000 });

  // Reopen: the label is gone from the saved expense.
  await page.locator('[data-testid^="expense-title-"]', { hasText: title }).click();
  await expect(page.getByTestId('edit-expense-title-input')).toHaveValue(title, { timeout: 10000 });
  await expect(page.getByTestId('edit-expense-label-picker-button')).toContainText('Select label...');
});
