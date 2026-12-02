const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const installFixture = require('./learning-platform-fixture.cjs');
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


test('admin imports a reviewed assessment bundle locally and saves only after explicit draft action', async ({ page }) => {
  await prepare(page);
  await page.goto('/admin.html');
  await page.locator('#admin-email').fill('admin@fixture.invalid');
  await page.locator('#admin-password').fill('fixture-password');
  await page.locator('#login-form button[type="submit"]').click();
  await expect(page.locator('#dashboard')).toBeVisible();
  await page.locator('[data-admin-tab="learning-platform-admin-panel"]').click();
  await expect(page.locator('#learning-platform-admin-panel')).toBeVisible();

  const questions = [
    { prompt: 'Question de test numéro un ?', options: ['Réponse A', 'Réponse B'], answer: 0, explanation: 'Explication valide numéro un.', points: 1 },
    { prompt: 'Question de test numéro deux ?', options: ['Réponse A', 'Réponse B'], answer: 1, explanation: 'Explication valide numéro deux.', points: 1 },
    { prompt: 'Question de test numéro trois ?', options: ['Réponse A', 'Réponse B'], answer: 0, explanation: 'Explication valide numéro trois.', points: 1 }
  ];
  const bundle = {
    schema_version: 1,
    status: 'review_draft_not_published',
    target: { study_level: '2BAC', study_tracks: ['2BACSVT'] },
    assessments: [{
      title: 'مسودة مستوردة للاختبار',
      description: 'حزمة اختبارية للتأكد من الاستيراد المحلي.',
      study_level: '2BAC',
      study_tracks: ['2BACSVT'],
      duration_minutes: 20,
      questions
    }]
  };
  await page.locator('#learning-assessment-import-file').setInputFiles({
    name: 'assessment-review.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(bundle))
  });
  await expect(page.locator('#learning-assessment-import-message')).toContainText('تم التحقق من الحزمة');
  await page.locator('#learning-assessment-import-choice').selectOption('0');
  await page.locator('#learning-assessment-import-load').click();
  await expect(page.locator('#learning-assessment-title')).toHaveValue('مسودة مستوردة للاختبار');
  await expect(page.locator('#learning-assessment-level')).toHaveValue('2BAC');
  await expect(page.locator('#learning-assessment-tracks input[value="2BACSVT"]')).toBeChecked();
  await expect(page.locator('#learning-assessment-reviewed')).not.toBeChecked();

  let state = await page.evaluate(() => window.__learningFixture.snapshot());
  expect(state.assessments).toHaveLength(0);
  await page.locator('[data-assessment-publish="false"]').click();
  await expect(page.locator('#learning-assessment-message')).toContainText('تم حفظ الاختبار كمسودة');
  state = await page.evaluate(() => window.__learningFixture.snapshot());
  expect(state.assessments).toHaveLength(1);
  expect(state.assessments[0].title).toBe('مسودة مستوردة للاختبار');
  expect(state.assessments[0].is_published).toBe(false);
});
