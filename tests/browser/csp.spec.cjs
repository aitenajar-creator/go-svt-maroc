const { test, expect } = require('@playwright/test');

// CSP strict gate (waves 1-3 complete; see
// docs/security/CSP-STAGED-ROLLOUT-PLAN.md and PHASE0-STATUS.md):
// every deployed page carries the CSP meta with NO 'unsafe-inline' in
// script-src (all executable inline blocks were extracted to
// same-origin files), and each page loads with zero
// securitypolicyviolation events. External network is aborted (only
// the local origin is served); aborting avoids fake SRI-mismatch
// violations for stubbed CDN responses. Exceptions not covered:
// googlea1bf7f405b31cf81.html (search-engine verification file; its
// content must stay exact), test-runner.html (local-only), and the
// non-deployed design-upgrade-v2/ drafts.
const CSP_PAGES = [
  'admin.html',
  'chat.html',
  'education-update.html',
  'education-updates.html',
  'index.html',
  'laboratory.html',
  'lesson-reader.html',
  'mobile-app.html',
  'offline.html',
  'parent-portal.html',
  'platform-management.html',
  'platform-messages.html',
  'platform.html',
  'professional-exam/index.html',
  'school-admin.html',
  'school-direction.html',
  'school-finance.html',
  'school-guardian.html',
  'school-invite.html',
  'school-student.html',
  'student-membrane-transport-lab.html',
  'student-molecular-lab.html',
  'student-physiology-lab.html',
  'student-task-categories.html',
  'student-task-view.html',
  'teacher-community.html',
  'teacher-public-library.html',
  'teacher-publication-admin.html',
  'teacher-resource-category.html',
  'teacher-school.html',
  'training/active-methods-svt.html',
  'training/assessment-support-remediation-svt.html',
  'training/case-study-communication-conflict-partnership.html',
  'training/case-study-councils-governance.html',
  'training/case-study-ethics-legislation-responsibility.html',
  'training/case-study-integrated-school-project.html',
  'training/conflict-management-mediation-school.html',
  'training/continuous-professional-development-reflective-practice.html',
  'training/education-governance-institutional-actors.html',
  'training/educational-clubs-integrated-activities.html',
  'training/educational-reform-inclusive-education.html',
  'training/educational-support-student-participation.html',
  'training/equity-inclusive-education-quality.html',
  'training/exam-center.html',
  'training/experimental-lab-field-environment-svt.html',
  'training/family-community-partnership-professional-relations.html',
  'training/foundations-transposition-epistemology-models.html',
  'training/full-three-hour-professional-situation-mock-exam.html',
  'training/group-dynamics-classroom-communication-animation.html',
  'training/growth-development-psychology.html',
  'training/index.html',
  'training/institutional-communication-coordination-change.html',
  'training/institutional-coordination-teamwork.html',
  'training/integrated-school-project-planning.html',
  'training/learning-barriers-classroom-support.html',
  'training/learning-difficulties-diagnostic-remediation.html',
  'training/learning-theories-comparative-guide.html',
  'training/mock-exam-01-school-governance-project.html',
  'training/mock-exam-02-professional-practice-ethics.html',
  'training/mock-exam-03-communication-school-relations.html',
  'training/mock-exam-comprehensive-three-descriptors.html',
  'training/mock-exam-didactics-svt.html',
  'training/mock-exam-educational-sciences.html',
  'training/mock-exam-final-strategy-correction.html',
  'training/mock-exam-official-weighted-svt.html',
  'training/moroccan-education-reform-referentials.html',
  'training/moroccan-education-system-history.html',
  'training/motivation-self-regulated-learning.html',
  'training/objective-obstacle-svt.html',
  'training/planning-scenario-management-svt.html',
  'training/professional-case-answer-qcm-strategy.html',
  'training/professional-case-diagnosis-evidence.html',
  'training/professional-case-intervention-action-plan.html',
  'training/professional-case-reading-decomposition.html',
  'training/professional-case-stakeholders-responsibility.html',
  'training/professional-communication-listening-feedback.html',
  'training/professional-competencies-teacher.html',
  'training/professional-legislation-ethics-teacher.html',
  'training/professional-situation-interactive-lab.html',
  'training/question-bank-01-professional-practices.html',
  'training/question-bank-02-school-governance.html',
  'training/question-bank-03-communication-relations.html',
  'training/question-bank-04-professional-case-method.html',
  'training/question-bank-05-didactics-svt.html',
  'training/question-bank-06-educational-sciences.html',
  'training/question-bank-performance-dashboard.html',
  'training/representations-svt.html',
  'training/school-councils-clubs-partnerships.html',
  'training/school-failure-dropout-prevention.html',
  'training/school-family-community-partnership.html',
  'training/school-inequality-cultural-capital-equity.html',
  'training/school-life-concept-climate-organization.html',
  'training/school-life-professional-analysis-psychology.html',
  'training/school-sociology-institution-functions.html',
  'training/school-vocational-guidance-student-project.html',
  'training/situation-problem-scientific-approaches.html',
  'training/teaching-methods-groupwork-environmental.html',
  'training/textbook-documents-tice-svt.html',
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

for (const pagePath of CSP_PAGES) {
  test(`CSP strict: ${pagePath} loads with zero policy violations`, async ({ page }) => {
    const response = await page.goto('/' + pagePath, { waitUntil: 'domcontentloaded' });
    expect(response?.status(), pagePath).toBe(200);
    const meta = page.locator('meta[http-equiv="Content-Security-Policy"]');
    await expect(meta).toHaveCount(1);
    const content = await meta.getAttribute('content');
    const scriptSrc = (content || '')
      .split(';')
      .map(part => part.trim())
      .find(part => part.startsWith('script-src')) || '';
    expect(scriptSrc, `${pagePath} script-src must not allow inline scripts`)
      .not.toContain("'unsafe-inline'");
    await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(500);
    const violations = await page.evaluate(() => window.__cspViolations || []);
    expect(violations, `${pagePath}: ${JSON.stringify(violations)}`).toEqual([]);
  });
}
