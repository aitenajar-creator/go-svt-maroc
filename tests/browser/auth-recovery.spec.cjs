const { test, expect } = require('@playwright/test');

test('password recovery sends a reset email and updates a recovered password accessibly', async ({ page }) => {
  await page.goto('/test-runner.html', { waitUntil: 'domcontentloaded' });
  await page.addScriptTag({ url: '/audit-reason-dialog.js' });
  await page.addScriptTag({ url: '/auth-recovery.js' });
  await page.evaluate(() => {
    const form = document.createElement('form');
    form.id = 'recovery-test-form';
    form.innerHTML = '<input id="recovery-test-email" type="email" value="Teacher@Example.com"><button type="submit">Login</button>';
    const message = document.createElement('p');
    message.id = 'recovery-test-message';
    document.body.append(form, message);
    window.__resetCalls = [];
    window.__updatedPasswords = [];
    window.__testAuthClient = {
      auth: {
        onAuthStateChange() { return { data: { subscription: { unsubscribe() {} } } }; },
        resetPasswordForEmail: async (email, options) => {
          window.__resetCalls.push({ email, options });
          return { error: null };
        },
        updateUser: async ({ password }) => {
          window.__updatedPasswords.push(password);
          return { error: null };
        },
        signOut: async () => ({ error: null })
      }
    };
    window.GOSVTAuthRecovery.attach({
      client: window.__testAuthClient,
      formId: 'recovery-test-form',
      emailId: 'recovery-test-email',
      messageId: 'recovery-test-message',
      forgotId: 'recovery-test-forgot'
    });
  });

  await page.click('#recovery-test-forgot');
  const reasonDialog = page.locator('dialog.gosvt-audit-dialog');
  await expect(reasonDialog).toBeVisible();
  await expect(reasonDialog.locator('textarea')).toHaveValue('Teacher@Example.com');
  await page.click('dialog button[type="submit"]');
  await expect(reasonDialog).toHaveCount(0);
  await expect(page.locator('#recovery-test-message')).toContainText('رابط إعادة تعيين كلمة المرور');
  const resetCall = await page.evaluate(() => window.__resetCalls[0]);
  expect(resetCall.email).toBe('teacher@example.com');
  expect(resetCall.options.redirectTo).toContain('/test-runner.html');

  await page.evaluate(() => {
    window.__resetFinished = false;
    window.GOSVTAuthRecovery.openPasswordResetDialog(window.__testAuthClient, () => { window.__resetFinished = true; });
  });
  const resetDialog = page.locator('dialog.gosvt-auth-reset-dialog');
  await expect(resetDialog).toBeVisible();
  await expect(resetDialog.locator('#gosvt-auth-reset-password')).toBeFocused();
  await resetDialog.locator('#gosvt-auth-reset-password').fill('short');
  await resetDialog.locator('#gosvt-auth-reset-confirm').fill('short');
  await resetDialog.locator('button[type="submit"]').click();
  await expect(resetDialog.locator('[role="alert"]')).toContainText('8');
  await resetDialog.locator('#gosvt-auth-reset-password').fill('new-password-123');
  await resetDialog.locator('#gosvt-auth-reset-confirm').fill('different-password');
  await resetDialog.locator('button[type="submit"]').click();
  await expect(resetDialog.locator('[role="alert"]')).toContainText('غير متطابقتين');
  await resetDialog.locator('#gosvt-auth-reset-confirm').fill('new-password-123');
  await resetDialog.locator('button[type="submit"]').click();
  await expect(resetDialog).toHaveCount(0);
  expect(await page.evaluate(() => window.__updatedPasswords)).toEqual(['new-password-123']);
  expect(await page.evaluate(() => window.__resetFinished)).toBe(true);
});
