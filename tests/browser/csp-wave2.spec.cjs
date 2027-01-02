const { test, expect } = require('@playwright/test');

// CSP Wave 2 (transitional): every remaining deployed page carries the
// Wave-2 meta policy (script-src adds temporary 'unsafe-inline' for the
// legacy inline blocks). See docs/security/CSP-STAGED-ROLLOUT-PLAN.md.
// External network is aborted (no fake SRI bodies); each page is its own
// test so the 30s per-test timeout stays comfortable.
const WAVE2_PAGES = [
  'chat.html',
  'education-update.html',
  'education-updates.html',
  'index.html',
  'laboratory.html',
  'lesson-reader.html',
  'mobile-app.html',
  'parent-portal.html',
  'platform-messages.html',
  'platform.html',
  'school-invite.html',
  'student-physiology-lab.html',
  'student-task-categories.html',
  'student-task-view.html',
  'teacher-community.html',
  'teacher-public-library.html',
  'teacher-resource-category.html',
  'professional-exam/index.html',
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

for (const pagePath of WAVE2_PAGES) {
  test(`CSP wave2: ${pagePath} loads with zero policy violations`, async ({ page }) => {
    const response = await page.goto('/' + pagePath, { waitUntil: 'domcontentloaded' });
    expect(response?.status(), pagePath).toBe(200);
    await expect(
      page.locator('meta[http-equiv="Content-Security-Policy"]')
    ).toHaveCount(1);
    await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(400);
    const violations = await page.evaluate(() => window.__cspViolations || []);
    expect(violations, `${pagePath}: ${JSON.stringify(violations)}`).toEqual([]);
  });
}
