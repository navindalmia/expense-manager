/**
 * Real E2E for issue #203: each expense card on the Group Expenses screen
 * shows "Paid by <name>" on the last card line, left of "Your share" ("you" for the logged-in
 * user), and its middle spend/status rows collapse via the card chevron.
 * Runs against live backend + Postgres + Expo web (see playwright.config.ts).
 */
import { test, expect } from '@playwright/test';

const API = 'http://localhost:4000/api';

async function login(page: import('@playwright/test').Page) {
  await page.goto('/');
  await page.getByTestId('email-input').fill('test@test.com');
  await page.getByTestId('password-input').fill('Test1234!');
  await page.getByTestId('submit-button').click();
  await expect(page.getByTestId('home-screen')).toBeVisible({ timeout: 15000 });
}

test.describe('Expense card shows who paid (issue #203)', () => {
  test('should show "Paid by you" on the last line and start collapsed on an expense the logged-in user paid', async ({ page }) => {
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

    // The blue summary starts collapsed to one balance line; the chevron expands it (44x44 target).
    await expect(page.getByTestId('summary-card-collapsed')).toBeVisible();
    await expect(page.getByTestId('summary-card')).toHaveCount(0);
    const sumToggle = await page.getByTestId('summary-toggle').boundingBox();
    expect(sumToggle!.width).toBeGreaterThanOrEqual(44);
    expect(sumToggle!.height).toBeGreaterThanOrEqual(44);
    await page.getByTestId('summary-toggle').click();
    await expect(page.getByTestId('summary-card')).toContainText('Tap to see settlement breakdown');
    // Collapsing via the chevron must not open Settlement.
    await page.getByTestId('summary-toggle').click();
    await expect(page.getByTestId('summary-card-collapsed')).toBeVisible();
    await expect(page.getByTestId('expense-list-screen')).toBeVisible();
    await expect(page.getByText('Tap to see settlement breakdown')).toHaveCount(0);
    // Expand again, then collapse. Persistence across relaunch is covered by the usePersistedBoolean
    // unit tests: a web reload returns to Home, not this screen, so it cannot be asserted here.
    await page.getByTestId('summary-toggle').click();
    await expect(page.getByTestId('summary-card')).toBeVisible();
    await page.getByTestId('summary-toggle').click();
    await expect(page.getByTestId('summary-card-collapsed')).toBeVisible();

    const paidBy = page.locator('[data-testid^="expense-paid-by-"]').first();
    await expect(paidBy).toHaveText(/^Paid by\s*you$/, { timeout: 10000 });
    const id = ((await paidBy.getAttribute('data-testid')) ?? '').replace('expense-paid-by-', '');

    // Same line as "Your share", paid by on the left and the share on the right.
    const shareBox = await page.getByTestId(`expense-share-label-${id}`).boundingBox();
    const paidByBox = await paidBy.boundingBox();
    expect(shareBox && paidByBox).toBeTruthy();
    expect(Math.abs((shareBox!.y + shareBox!.height / 2) - (paidByBox!.y + paidByBox!.height / 2))).toBeLessThan(4);
    expect(paidByBox!.x).toBeLessThan(shareBox!.x);
    // Only the "Paid by" label is a pill (grey background); the name is plain text.
    const label = page.locator(`[data-testid="expense-paid-by-label-${id}"]`);
    const name = page.locator(`[data-testid="expense-paid-by-name-${id}"]`);
    await expect(label).toHaveText('Paid by');
    await expect(name).toHaveText('you');
    await expect(label).toHaveCSS('background-color', 'rgb(240, 240, 240)');
    await expect(name).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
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
    // Category stays a pill (grey background), not bare text.
    await expect(page.getByTestId(`expense-category-${id}`)).toHaveCSS('background-color', 'rgb(240, 240, 240)');
    // The chevron must not also trigger the card's tap-to-edit.
    await expect(page.getByTestId('edit-expense-title-input')).toHaveCount(0);
    await expect(page.getByTestId('expense-list-screen')).toBeVisible();
    await page.getByTestId(`expense-toggle-${id}`).click();
    await expect(page.getByTestId(`expense-details-${id}`)).toHaveCount(0);
  });
  test('should list day sections newest-first with each expense under its own day and a localised "Your share" row', async ({ page, request }) => {
    const loginRes = await request.post(`${API}/auth/login`, {
      data: { email: 'test@test.com', password: 'Test1234!' },
    });
    expect(loginRes.ok(), 'login API call should succeed').toBeTruthy();
    const headers = { Authorization: `Bearer ${(await loginRes.json()).data.token}` };

    const groupRes = await request.post(`${API}/groups`, {
      headers,
      data: { name: `E2E DayOrder ${Date.now()}`, currency: 'GBP' },
    });
    expect(groupRes.ok(), 'create-group API call should succeed').toBeTruthy();
    const groupId: number = (await groupRes.json()).data.id;
    const me: number = (await (await request.get(`${API}/groups/${groupId}`, { headers })).json()).data.createdBy.id;
    const cats = (await (await request.get(`${API}/categories`, { headers })).json()).data;
    expect(cats.length, 'seeded categories are required').toBeGreaterThan(0);

    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const todayKey = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    // Date-only values (as the date picker writes), deliberately not in date order, plus one created now.
    const seeded: Array<{ title: string; date: string }> = [
      { title: 'Mid', date: '2024-03-11' },
      { title: 'Oldest', date: '2024-03-08' },
      { title: 'Newest', date: '2024-03-14' },
      { title: 'Now', date: now.toISOString() },
    ];
    const ids: Record<string, number> = {};
    try {
      for (const e of seeded) {
        const res = await request.post(`${API}/expenses`, {
          headers,
          data: {
            title: e.title, amount: 10, groupId, paidById: me,
            categoryId: cats[0].id, splitWithIds: [me], expenseDate: e.date,
          },
        });
        expect(res.ok(), `create-expense ${e.title} should succeed`).toBeTruthy();
        ids[e.title] = (await res.json()).data.id;
      }

      await login(page);
      await page.getByText(`E2E DayOrder`, { exact: false }).first().click();
      await expect(page.getByTestId('expense-list-screen')).toBeVisible({ timeout: 10000 });
      await expect(page.getByTestId(`expense-item-${ids.Now}`)).toBeVisible({ timeout: 10000 });

      const keys = (await page.locator('[data-testid^="date-header-"]').evaluateAll(
        (els) => els.map((el) => el.getAttribute('data-testid') ?? ''),
      )).map((t) => t.replace('date-header-', ''));
      expect(keys).toEqual([todayKey, '2024-03-14', '2024-03-11', '2024-03-08']);

      // Each expense sits vertically between its own header and the next one.
      for (let i = 0; i < keys.length; i += 1) {
        const title = ['Now', 'Newest', 'Mid', 'Oldest'][i];
        const head = await page.getByTestId(`date-header-${keys[i]}`).boundingBox();
        const item = await page.getByTestId(`expense-item-${ids[title]}`).boundingBox();
        expect(head && item).toBeTruthy();
        expect(item!.y, `${title} is below its header`).toBeGreaterThan(head!.y);
        if (i + 1 < keys.length) {
          const nextHead = await page.getByTestId(`date-header-${keys[i + 1]}`).boundingBox();
          expect(item!.y, `${title} is above the next header`).toBeLessThan(nextHead!.y);
        }
      }

      await expect(page.getByTestId(`expense-share-label-${ids.Newest}`)).toContainText('Your share');
    } finally {
      for (const id of Object.values(ids)) await request.delete(`${API}/expenses/${id}`, { headers });
      await request.delete(`${API}/groups/${groupId}`, { headers });
    }
  });
});
