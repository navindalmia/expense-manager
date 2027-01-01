/**
 * Regression (#265): a payer included in an AMOUNT split must see their own
 * entered amount on the expense card. Real backend + Postgres + Expo web;
 * same prerequisites as issue-46-expense-card-share-percentage.spec.ts.
 */

import { test, expect } from '@playwright/test';

const HOST_EMAIL = 'test@test.com';
const HOST_PASSWORD = 'Test1234!';
const API_BASE_URL = 'http://localhost:4000/api';

async function login(page: import('@playwright/test').Page) {
  await page.goto('/');
  await page.getByTestId('email-input').fill(HOST_EMAIL);
  await page.getByTestId('password-input').fill(HOST_PASSWORD);
  await page.getByTestId('submit-button').click();
  await expect(page.getByTestId('home-screen')).toBeVisible({ timeout: 15000 });
}

test.describe('Expense card share, payer included in AMOUNT split (#265)', () => {
  test('host splitting 40/60 with a guest sees 40.00 as their own share, not 0.00', async ({ page, request }) => {
    const runId = Date.now();
    const guestEmail = `e2e-amount-guest-${runId}@test.com`;
    const groupName = `E2E Amount Group ${runId}`;

    // Real signup for the guest via the API (matches this repo's existing
    // e2e/ convention -- e.g. issue-47-delete-group-ui.spec.ts's login() pattern --
    // of going through the real API/UI rather than seeding the DB
    // directly).
    await request.post(`${API_BASE_URL}/auth/signup`, {
      data: { email: guestEmail, password: 'Test1234!', name: 'E2E Guest' },
    });

    await login(page);

    // Create a fresh group and add the guest as a real member.
    await page.getByTestId('add-group-button').click();
    await page.getByTestId('group-name-input').fill(groupName);
    await page.getByTestId('create-button').click();
    await expect(page.getByTestId('add-member-email-input')).toBeVisible({ timeout: 10000 });
    await page.getByTestId('add-member-email-input').fill(guestEmail);
    await page.getByTestId('add-member-add-button').click();
    // AddMemberModal shows a brief success state (~1.5s) then calls
    // onMemberAdded, which closes the modal itself -- no manual close
    // click needed (and racing one against the auto-close was flaky).
    await expect(page.getByTestId('add-member-close-button')).toHaveCount(0, { timeout: 10000 });

    await expect(page.getByText(groupName)).toBeVisible({ timeout: 10000 });
    await page.getByText(groupName).click();
    await expect(page.getByTestId('expense-list-screen')).toBeVisible({ timeout: 10000 });

    // Add a "Dinner" expense, paid by the host (default), 100.
    await page.getByTestId('add-expense-button').click();
    await expect(page.getByTestId('edit-expense-title-input')).toBeVisible({ timeout: 10000 });
    await page.getByTestId('edit-expense-title-input').fill('Dinner');
    await page.getByTestId('edit-expense-amount-input').fill('100');

    // Both members are selected by default; enter unequal exact amounts.
    await page.getByTestId('edit-expense-split-type-picker-button').click();
    await page.getByTestId('edit-expense-split-type-option-AMOUNT').click();

    const hostToggle = page.locator('[data-testid^="split-member-toggle-"]').filter({ hasText: 'Payer' }).first();
    const hostId = (await hostToggle.getAttribute('data-testid'))?.replace('split-member-toggle-', '');
    const hostInput = page.getByTestId(`split-member-amount-input-${hostId}`);
    const guestInput = page.locator(
      `[data-testid^="split-member-amount-input-"]:not([data-testid="split-member-amount-input-${hostId}"])`
    );
    await hostInput.fill('40');
    await guestInput.fill('60');
    await expect(hostInput).toHaveValue('40');

    await page.getByTestId('edit-expense-save-button').click();
    await expect(page.getByTestId('expense-list-screen')).toBeVisible({ timeout: 10000 });
    // Scoped by testID prefix, not plain text -- stale "Dinner"-titled
    // expenses/groups from earlier local runs can otherwise make a bare
    // getByText('Dinner') ambiguous.
    await expect(page.locator('[data-testid^="expense-title-"]', { hasText: 'Dinner' })).toBeVisible({ timeout: 10000 });

    // The bug: the payer's share was amount - sum(all split amounts) = 0.00.
    const shareText = page.locator('[data-testid^="expense-your-share-"]').first();
    await expect(shareText).toHaveText('GBP 40.00', { timeout: 10000 });
  });
});
