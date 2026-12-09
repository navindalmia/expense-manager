/**
 * Real E2E for issue #203: each expense card on the Group Expenses screen
 * shows "paid by <name>" on the last card line, left of "Your share" ("you" for the logged-in
 * user), and its middle spend/status rows collapse via the card chevron.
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
  test('should show "paid by you" on the last line and start collapsed on an expense the logged-in user paid', async ({ page }) => {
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
    await expect(paidBy).toHaveText('paid by you', { timeout: 10000 });
    const id = ((await paidBy.getAttribute('data-testid')) ?? '').replace('expense-paid-by-', '');

    // Same line as "Your share", paid by on the left and the share on the right.
    const shareBox = await page.getByTestId(`expense-share-label-${id}`).boundingBox();
    const paidByBox = await paidBy.boundingBox();
    expect(shareBox && paidByBox).toBeTruthy();
    expect(Math.abs((shareBox!.y + shareBox!.height / 2) - (paidByBox!.y + paidByBox!.height / 2))).toBeLessThan(4);
    expect(paidByBox!.x).toBeLessThan(shareBox!.x);
    // Category is hidden while collapsed.
    await expect(page.getByTestId(`expense-category-${id}`)).toHaveCount(0);

    // Chevron touch area is at least 44x44.
    const toggleBox = await page.getByTestId(`expense-toggle-${id}`).boundingBox();
    expect(toggleBox!.width).toBeGreaterThanOrEqual(44);
    expect(toggleBox!.height).toBeGreaterThanOrEqual(44);
    // Chevron sits right of the amount and does not overlap its text.
    const amountBox = await page.getByTestId(`expense-amount-${id}`).boundingBox();
    expect(toggleBox!.x).toBeGreaterThanOrEqual(amountBox!.x + amountBox!.width - 1);

    // Cards start collapsed when no Compact view preference is saved.
    await expect(page.getByTestId(`expense-details-${id}`)).toHaveCount(0);
    await page.getByTestId(`expense-toggle-${id}`).click();
    await expect(page.getByTestId(`expense-details-${id}`)).toBeVisible();
    await expect(page.getByTestId(`expense-category-${id}`)).toBeVisible();
    // The chevron must not also trigger the card's tap-to-edit.
    await expect(page.getByTestId('edit-expense-title-input')).toHaveCount(0);
    await expect(page.getByTestId('expense-list-screen')).toBeVisible();
    await page.getByTestId(`expense-toggle-${id}`).click();
    await expect(page.getByTestId(`expense-details-${id}`)).toHaveCount(0);
  });
});
