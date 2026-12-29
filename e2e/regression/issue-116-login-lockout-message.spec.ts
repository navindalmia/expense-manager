/**
 * Real E2E for issue #116: after repeated wrong passwords the login screen shows the
 * "account locked, try again in N minutes" message (from the real backend, not a mock),
 * and a correct password is still refused while the lock holds.
 *
 * Prerequisites (not started by this test -- see playwright.config.ts): Postgres migrated,
 * backend on :4000 (REQUIRE_EMAIL_VERIFICATION=false), `npx expo start --web` on :8081.
 * The account is created through the real signup API with a unique email, so reruns never
 * collide and the shared test@test.com account is never locked.
 *
 * Run: npx playwright test e2e/regression/issue-116-login-lockout-message.spec.ts
 */
import { test, expect, Page } from '@playwright/test';

const API = process.env.E2E_API_URL ?? 'http://localhost:4000/api';
const PASSWORD = 'Test1234!';
const LOCKOUT_THRESHOLD = 5;

async function submitLogin(page: Page, email: string, password: string): Promise<void> {
  await page.getByTestId('email-input').fill(email);
  await page.getByTestId('password-input').fill(password);
  await page.getByTestId('submit-button').click();
}

test.describe('Login lockout message (issue #116)', () => {
  test('shows the locked-with-minutes message after repeated wrong passwords, even for the right password', async ({ page, request }) => {
    const email = `lockout-e2e-${Date.now()}@example.com`;
    const signup = await request.post(`${API}/auth/signup`, {
      data: { email, password: PASSWORD, name: 'Lockout Tester' },
    });
    expect(signup.ok()).toBeTruthy();

    await page.goto('/');
    for (let attempt = 0; attempt < LOCKOUT_THRESHOLD; attempt += 1) {
      await submitLogin(page, email, 'Wrong1234!');
      await expect(page.getByTestId('login-error-banner')).toBeVisible();
    }

    // The next attempt is refused by the lock; the correct password must not get in.
    await submitLogin(page, email, PASSWORD);
    await expect(page.getByTestId('login-error-banner')).toContainText(/locked/i);
    await expect(page.getByTestId('login-error-banner')).toContainText(/\d+ minutes?/);
    await expect(page.getByTestId('home-screen')).toHaveCount(0);
  });
});
