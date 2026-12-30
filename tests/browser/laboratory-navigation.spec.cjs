const { test, expect } = require('@playwright/test');

test('laboratory station index and next-station action navigate, persist and resume progress', async ({ page }) => {
  await page.route('**/*', route => new URL(route.request().url()).origin === 'http://127.0.0.1:8765' ? route.continue() : route.abort());
  await page.goto('/laboratory.html');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  const index = page.locator('[data-lab-station-nav]');
  const next = page.locator('[data-lab-next-station]');
  await expect(index).toBeVisible();
  await expect(index.locator('[data-lab-station-link]')).toHaveCount(21);
  await expect(next).toHaveAttribute('data-lab-next-station', 'microscope-lab');

  await next.click();
  await expect(page.locator('#microscope-lab .gs-lab-section-heading h2')).toBeFocused();

  await index.locator('summary').click();
  await index.locator('[data-lab-station-link="cell-lab"]').click();
  await expect(page.locator('#cell-lab .gs-lab-section-heading h2')).toBeFocused();

  await page.locator('[data-lab-complete="cell-lab"]').click();
  await expect(page.locator('[data-lab-complete="cell-lab"]')).toContainText('منجزة');
  await expect(index.locator('[data-lab-station-state="cell-lab"]')).toContainText('منجزة');

  await page.locator('[data-lab-complete="microscope-lab"]').click();
  await expect(next).toHaveAttribute('data-lab-next-station', 'dna-pairing-lab');
  await expect(next).toHaveAttribute('title', 'بناء السلسلة المكملة للـADN');

  await page.reload();
  await expect(page.locator('[data-lab-progress-count]')).toHaveText('2 / 21');
  await expect(next).toHaveAttribute('data-lab-next-station', 'dna-pairing-lab');
  await expect(index.locator('[data-lab-station-state="microscope-lab"]')).toContainText('منجزة');
  await expect(index.locator('[data-lab-station-state="cell-lab"]')).toContainText('منجزة');
  await expect(index.locator('[data-lab-station-state="dna-pairing-lab"]')).toContainText('غير مستكشفة');

  await page.setViewportSize({ width: 390, height: 844 });
  await index.locator('summary').click();
  await index.locator('[data-lab-station-link="dna-pairing-lab"]').click();
  await expect(page.locator('#dna-pairing-lab .gs-lab-section-heading h2')).toBeFocused();
  await expect(index.locator('details')).not.toHaveAttribute('open', '');
});
