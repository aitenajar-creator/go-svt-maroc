const { test, expect } = require('@playwright/test');

test('professional profile panel remains RTL and usable on desktop and mobile', async ({ page }) => {
  await page.setViewportSize({ width: 1365, height: 900 });
  await page.goto('/teacher-community.html', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('#tc-profile-form')).toHaveCount(1);

  // The real dashboard is authentication-gated. Reveal only the static dashboard
  // shell for this layout/navigation test; database writes are covered by PGlite.
  await page.locator('#tc-dashboard').evaluate(element => { element.hidden = false; });
  await page.getByRole('tab', { name: 'ملفي المهني' }).click();
  await expect(page.locator('#tc-profile-panel')).toBeVisible();
  await expect(page.locator('#tc-profile-name')).toBeVisible();
  await expect(page.locator('#tc-profile-bio')).toBeVisible();
  await expect(page.getByRole('button', { name: 'حفظ الملف المهني' })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
  await expect(page.locator('#tc-profile-panel')).toBeVisible();
});

test('teacher community keeps the shared library and workspace tools reachable together', async ({ page }) => {
  await page.route('**/*', route => new URL(route.request().url()).origin === 'http://127.0.0.1:8765' ? route.continue() : route.abort());
  await page.setViewportSize({ width: 1365, height: 900 });
  await page.goto('/teacher-community.html', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#library')).toBeVisible();
  await expect(page.locator('#tc-workspace-nav')).toHaveCount(1);
  await expect(page.locator('#tc-workspace-nav')).toBeHidden();
  await page.locator('#tc-workspace-nav').evaluate(element => { element.hidden = false; });
  await expect(page.locator('#tc-workspace-nav')).toBeVisible();
  await expect(page.locator('#tc-workspace-nav [data-workspace-upload]')).toBeVisible();
  await expect(page.locator('#tc-workspace-nav [data-workspace-panel="mine"]')).toBeVisible();
  await page.locator('#tc-dashboard').evaluate(element => { element.hidden = false; });
  await expect(page.locator('#tc-dashboard')).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
});

test('category pages keep the shared library focus while exposing workspace shortcuts', async ({ page }) => {
  await page.route('**/*', route => new URL(route.request().url()).origin === 'http://127.0.0.1:8765' ? route.continue() : route.abort());
  await page.setViewportSize({ width: 1365, height: 900 });
  await page.goto('/teacher-community.html?category=lesson#library', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#library')).toBeVisible();
  await expect(page.locator('#tc-category')).toHaveValue('lesson');
  await page.locator('#tc-workspace-nav').evaluate(element => { element.hidden = false; });
  await expect(page.locator('#tc-workspace-nav [data-workspace-upload]')).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
});

test('community admin bulk member toolbar stays usable on desktop and mobile', async ({ page }) => {
  await page.route('**/*', route => new URL(route.request().url()).origin === 'http://127.0.0.1:8765' ? route.continue() : route.abort());
  await page.setViewportSize({ width: 1365, height: 900 });
  await page.goto('/teacher-community.html', { waitUntil: 'domcontentloaded' });
  await page.locator('#tc-dashboard').evaluate(element => { element.hidden = false; });
  await page.locator('#tc-admin-tab').evaluate(element => { element.hidden = false; });
  await page.locator('#tc-admin-panel').evaluate(element => { element.hidden = false; });
  await expect(page.locator('#tc-admin-member-bulk')).toBeVisible();
  await expect(page.locator('#tc-admin-member-select-all')).toBeDisabled();
  await expect(page.locator('#tc-admin-member-bulk-approve')).toBeDisabled();
  await expect(page.locator('#tc-admin-members-export')).toBeVisible();
  await expect(page.locator('#tc-admin-member-selected-count')).toHaveText('لم يتم تحديد أي عضو');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('#tc-admin-member-bulk')).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
});
