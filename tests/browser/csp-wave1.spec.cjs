const { test, expect } = require('@playwright/test');

// CSP Wave 1: every page with zero inline script blocks carries the CSP
// meta (see docs/security/CSP-STAGED-ROLLOUT-PLAN.md). This spec loads
// each Wave-1 page with all external network aborted and asserts that
// the browser reports zero securitypolicyviolation events. Aborting
// (rather than fulfilling empty bodies) avoids fake SRI-mismatch
// violations for the stubbed jsDelivr responses used by older specs.
const WAVE1_PAGES = [
  'admin.html',
  'offline.html',
  'platform-management.html',
  'school-admin.html',
  'school-direction.html',
  'school-finance.html',
  'school-guardian.html',
  'school-student.html',
  'student-membrane-transport-lab.html',
  'student-molecular-lab.html',
  'teacher-publication-admin.html',
  'teacher-school.html',
  'virtual-school.html',
];

test.beforeEach(async ({ page }) => {
  await page.route('**/*', route =>
    new URL(route.request().url()).origin === 'http://127.0.0.1:8765'
      ? route.continue()
      : route.abort());
  await page.addInitScript(() => {
    window.__cspViolations = [];
    document.addEventListener('securitypolicyviolation', event => {
      window.__cspViolations.push({
        directive: event.violatedDirective || '',
        blocked: event.blockedURI || '',
      });
    });
  });
});

for (const pagePath of WAVE1_PAGES) {
  test(`CSP wave1: ${pagePath} loads with zero policy violations`, async ({ page }) => {
    const response = await page.goto('/' + pagePath, { waitUntil: 'domcontentloaded' });
    expect(response?.status(), pagePath).toBe(200);
    await expect(
      page.locator('meta[http-equiv="Content-Security-Policy"]')
    ).toHaveCount(1);
    await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(500);
    const violations = await page.evaluate(() => window.__cspViolations || []);
    expect(violations, `${pagePath}: ${JSON.stringify(violations)}`).toEqual([]);
  });
}
