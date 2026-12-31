/**
 * Real E2E (Expo web + live backend): moving screen text into string tables must not change what a
 * French-locale device sees on the About screen and the delete-group dialog.
 *
 * Prerequisites as in playwright.config.ts, plus test user test@test.com / Test1234!.
 */
import { test, expect } from '@playwright/test';

test.use({ locale: 'fr-FR' });

test('should keep the English About labels and delete-group dialog on a French-locale device', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('email-input').fill('test@test.com');
  await page.getByTestId('password-input').fill('Test1234!');
  await page.getByTestId('submit-button').click();
  await expect(page.getByTestId('home-screen')).toBeVisible({ timeout: 15000 });

  const groupName = `E2E Locale ${Date.now()}`;
  await page.getByTestId('add-group-button').click();
  await page.getByTestId('group-name-input').fill(groupName);
  await page.getByTestId('create-button').click();
  await page.getByTestId('add-member-close-button').click();
  const groupCard = page.locator('[data-testid^="group-item-"]').filter({ hasText: groupName });
  await groupCard.locator('[data-testid^="edit-group-button-"]').click();
  await expect(page.getByTestId('edit-group-delete-button')).toContainText('Delete Group');

  let message = '';
  page.once('dialog', (dialog) => {
    message = dialog.message();
    void dialog.accept(); // also removes the group this test created
  });
  await page.getByTestId('edit-group-delete-button').click();
  await expect(page.getByText(groupName)).toHaveCount(0, { timeout: 10000 });
  expect(message).toContain('Are you sure you want to delete');

  await page.getByTestId('home-menu-button').click();
  await page.getByTestId('home-menu-about').click();
  await expect(page.getByTestId('about-screen')).toContainText('Update');
});
