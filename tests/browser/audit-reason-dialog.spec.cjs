const { test, expect } = require('@playwright/test');

test('audited reason dialog validates length, restores focus and resolves cancel safely', async ({ page }) => {
  await page.goto('/test-runner.html', { waitUntil: 'domcontentloaded' });
  await page.addScriptTag({ url: '/audit-reason-dialog.js' });
  await page.evaluate(() => {
    const trigger = document.createElement('button');
    trigger.id = 'audit-dialog-trigger';
    trigger.type = 'button';
    trigger.textContent = 'Open audit dialog';
    document.body.append(trigger);
    window.__auditDialogResult = 'pending';
    trigger.addEventListener('click', async () => {
      window.__auditDialogResult = await window.GOSVTAuditDialog.open({
        title: 'Suspend institution',
        message: 'Confirm suspension?',
        label: 'Administrative reason (at least 20 characters)',
        confirmLabel: 'Suspend',
        cancelLabel: 'Cancel',
        minLength: 20,
        maxLength: 1000,
        errorMessage: 'A clear administrative reason is required.'
      });
    });
  });

  const dialog = page.locator('dialog.gosvt-audit-dialog');
  const textarea = dialog.locator('textarea');

  await page.click('#audit-dialog-trigger');
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('aria-modal', 'true');
  await expect(dialog).toHaveAttribute('aria-labelledby', /gosvt-audit-dialog-\d+-title/);
  await expect(textarea).toBeFocused();

  await page.fill('dialog textarea', 'short');
  await page.click('dialog button[type="submit"]');
  await expect(dialog.locator('[role="alert"]')).toBeVisible();
  await expect(dialog.locator('[role="alert"]')).toHaveText('A clear administrative reason is required.');
  await expect(dialog).toBeVisible();

  const reason = 'Documented suspension after compliance review';
  await page.fill('dialog textarea', reason);
  await page.click('dialog button[type="submit"]');
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(() => window.__auditDialogResult)).toBe(reason);
  await expect(page.locator('#audit-dialog-trigger')).toBeFocused();

  await page.click('#audit-dialog-trigger');
  await page.fill('dialog textarea', 'ignored text');
  await page.click('dialog .gosvt-audit-dialog-cancel');
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(() => window.__auditDialogResult)).toBeNull();

  await page.click('#audit-dialog-trigger');
  await page.fill('dialog textarea', 'ignored by escape');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(() => window.__auditDialogResult)).toBeNull();

  await page.evaluate(() => {
    const trigger = document.createElement('button');
    trigger.id = 'audit-confirm-trigger';
    trigger.type = 'button';
    trigger.textContent = 'Open confirm dialog';
    document.body.append(trigger);
    window.__auditConfirmResult = 'pending';
    trigger.addEventListener('click', async () => {
      window.__auditConfirmResult = await window.GOSVTAuditDialog.confirm({
        title: 'Publish announcement',
        message: 'Send notifications to selected audiences?',
        confirmLabel: 'Publish',
        cancelLabel: 'Cancel'
      });
    });
  });
  await page.click('#audit-confirm-trigger');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('textarea')).toHaveCount(0);
  await expect(dialog.locator('.gosvt-audit-dialog-cancel')).toBeFocused();
  await page.click('dialog button[type="submit"]');
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(() => window.__auditConfirmResult)).toBe(true);

  await page.click('#audit-confirm-trigger');
  await page.click('dialog .gosvt-audit-dialog-cancel');
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(() => window.__auditConfirmResult)).toBe(false);

  await page.evaluate(() => {
    const trigger = document.createElement('button');
    trigger.id = 'audit-notice-trigger';
    trigger.type = 'button';
    trigger.textContent = 'Open notice dialog';
    document.body.append(trigger);
    window.__auditNoticeResult = 'pending';
    trigger.addEventListener('click', async () => {
      await window.GOSVTAuditDialog.notice({
        title: 'Export unavailable',
        message: 'The export service is currently offline.',
        confirmLabel: 'OK'
      });
      window.__auditNoticeResult = 'closed';
    });
  });
  await page.click('#audit-notice-trigger');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('textarea')).toHaveCount(0);
  await expect(dialog.locator('.gosvt-audit-dialog-cancel')).toBeHidden();
  await expect(dialog.locator('button[type="submit"]')).toBeFocused();
  await page.click('dialog button[type="submit"]');
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(() => window.__auditNoticeResult)).toBe('closed');
  await expect(page.locator('#audit-notice-trigger')).toBeFocused();
});
