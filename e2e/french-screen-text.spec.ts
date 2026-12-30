/**
 * Real E2E (Expo web + live backend): a French browser locale gets French text on the
 * About screen and in the delete-group dialog.
 *
 * Prerequisites as in playwright.config.ts, plus test user test@test.com / Test1234!.
 */
import { test, expect } from '@playwright/test';

test.use({ locale: 'fr-FR' });

test('should show French About labels and delete-group dialog when the locale is French', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('email-input').fill('test@test.com');
  await page.getByTestId('password-input').fill('Test1234!');
  await page.getByTestId('submit-button').click();
  await expect(page.getByTestId('home-screen')).toBeVisible({ timeout: 15000 });

  const groupName = `E2E Francais ${Date.now()}`;
  await page.getByTestId('add-group-button').click();
  await page.getByTestId('group-name-input').fill(groupName);
  await page.getByTestId('create-button').click();
  await page.getByTestId('add-member-close-button').click();
  const groupCard = page.locator('[data-testid^="group-item-"]').filter({ hasText: groupName });
  await groupCard.locator('[data-testid^="edit-group-button-"]').click();
  await expect(page.getByTestId('edit-group-delete-button')).toContainText('Supprimer le groupe');

  let message = '';
  page.once('dialog', (dialog) => {
    message = dialog.message();
    void dialog.accept(); // confirm, which also removes the group this test created
  });
  await page.getByTestId('edit-group-delete-button').click();
  await expect(page.getByText(groupName)).toHaveCount(0, { timeout: 10000 });
  expect(message).toContain('Supprimer le groupe');
  expect(message).toContain('Voulez-vous vraiment supprimer');

  await page.getByTestId('home-menu-button').click();
  await page.getByTestId('home-menu-about').click();
  await expect(page.getByTestId('about-screen')).toContainText('Mise à jour');
});
