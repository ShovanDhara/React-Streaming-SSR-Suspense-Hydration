import { expect, test } from '@playwright/test';

test('renders server content and hydrates interactive controls', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'React Streaming SSR Playground' })).toBeVisible();
  await expect(page.getByTestId('hydration-status')).toHaveText('Hydrated');
  await page.getByRole('button', { name: /Interactive counter/ }).first().click();
  await expect(page.locator('output').first()).toHaveText('1');
});

test('renders the intentional mismatch scenario', async ({ page }) => {
  await page.goto('/?demo=mismatch');
  await expect(page.getByText(/Intentional hydration mismatch/)).toBeVisible();
});

test('contains a component-level error fallback', async ({ page }) => {
  await page.goto('/?demo=error');
  await expect(page.getByRole('alert')).toContainText('This section failed');
});
