const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const installFixture = require('./lesson-reader-fixture.cjs');
const root = path.resolve(__dirname, '../..');

async function prepare(page) {
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://127.0.0.1:8765') {
      if (url.hostname === 'cdn.jsdelivr.net' && url.pathname.includes('supabase-js')) {
        return route.fulfill({ contentType: 'application/javascript', body: '' });
      }
      return route.abort();
    }
    if (url.pathname === '/supabase-config.js') {
      return route.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(path.join(root, 'supabase-config.js'), 'utf8') });
    }
    return route.continue();
  });
  await page.addInitScript({ content: '(' + installFixture.toString() + ')();' });
}

test('lesson reader explicit completion is saved, announced and reloaded as completed', async ({ page }) => {
  await prepare(page);
  await page.goto('/lesson-reader.html?id=20000000-0000-4000-8000-000000000101');

  const completionPanel = page.locator('.gs-lesson-completion');
  const button = page.locator('#gs-lesson-complete');
  const status = page.locator('#gs-lesson-complete-status');
  await expect(completionPanel).toBeVisible();
  await expect(button).toBeEnabled();
  await expect(button).toContainText('أتممت هذا الدرس');
  await expect(status).toHaveText('');

  await button.click();
  await expect(button).toBeDisabled();
  await expect(button).toContainText('تم تسجيل الإنجاز');
  await expect(status).toContainText('تم حفظ إنجاز هذا الدرس');

  const saved = await page.evaluate(() => window.__readerFixture.snapshot());
  expect(saved).toHaveLength(1);
  expect(saved[0]).toMatchObject({
    student_id: '20000000-0000-4000-8000-000000000002',
    content_key: 'private-lesson:20000000-0000-4000-8000-000000000101',
    content_type: 'lesson',
    completed: true
  });

  await page.reload();
  await expect(completionPanel).toBeVisible();
  await expect(button).toBeDisabled();
  await expect(button).toContainText('تم إنجاز هذا الدرس');
  await expect(status).toContainText('مسجل كمكتمل');
});
