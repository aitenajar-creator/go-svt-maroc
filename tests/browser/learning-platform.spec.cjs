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

async function offlineCatalog(page) {
  await page.route('**/student-platform-catalog.json*', route => route.abort());
}

const questions = [
  { prompt: 'Quel organite réalise la respiration cellulaire ?', options: ['Mitochondrie', 'Ribosome', 'Noyau'], answer: 0, explanation: 'La mitochondrie participe à la respiration cellulaire.', points: 1 },
  { prompt: 'Quelle molécule porte l’information génétique ?', options: ['ADN', 'Glucose', 'Eau'], answer: 0, explanation: 'L’ADN porte l’information génétique.', points: 1 },
  { prompt: 'Où se déroule la photosynthèse ?', options: ['Chloroplaste', 'Lysosome', 'Appareil de Golgi'], answer: 0, explanation: 'La photosynthèse se déroule dans les chloroplastes.', points: 1 }
];

async function createPublishedAssessment(page, track = '2BACSVT') {
  await page.goto('/admin.html');
  await page.locator('#admin-email').fill('admin@fixture.invalid');
  await page.locator('#admin-password').fill('fixture-password');
  await page.locator('#login-form button[type="submit"]').click();
  await expect(page.locator('#dashboard')).toBeVisible();
  await page.locator('[data-admin-tab="learning-platform-admin-panel"]').click();
  await expect(page.locator('#learning-platform-admin-panel')).toBeVisible();
  await page.locator('#learning-assessment-title').fill('اختبار تكاملي تجريبي');
  await page.locator('#learning-assessment-description').fill('اختبار آلي معزول لمسار التقييم.');
  await page.locator('#learning-assessment-level').selectOption('2BAC');
  const trackBoxes = page.locator('#learning-assessment-tracks input');
  for (let i = 0; i < await trackBoxes.count(); i++) {
    if (await trackBoxes.nth(i).isChecked()) await trackBoxes.nth(i).uncheck();
  }
  await page.locator('#learning-assessment-tracks input[value="' + track + '"]').check();
  await page.locator('#learning-assessment-duration').fill('10');
  await page.locator('#learning-assessment-json').fill(JSON.stringify(questions));
  await page.locator('#learning-assessment-reviewed').check();
  await page.locator('[data-assessment-publish="true"]').click();
  await expect(page.locator('#learning-assessment-message')).toContainText('تم حفظ الاختبار ونشره');
  await expect(page.locator('#learning-assessments-list')).toContainText('اختبار تكاملي تجريبي');
}

async function signInStudent(page, mismatch = false) {
  await page.goto('/index.html' + (mismatch ? '?trackMismatch=1' : '') + '#student-space');
  await page.locator('#gs-l-email').fill('student@fixture.invalid');
  await page.locator('#gs-l-pwd').fill('fixture-password');
  await page.locator('form[data-form="login"] button[type="submit"]').click();
  await expect.poll(() => page.evaluate(() => window.StudentAccount?.getSyncStatus().phase)).toBe('ready');
  await expect(page.locator('#student-space-content .gs-learning-platform')).toBeVisible();
  await page.locator('#student-space-content .sp-nav [data-sp-route="quizzes"]').click();
}

test('admin publishes an assessment, the matching learner submits it, and admin sees the server grade', async ({ context }) => {
  const admin = await context.newPage();
  const learner = await context.newPage();
  await prepare(admin);
  await prepare(learner);
  await createPublishedAssessment(admin);

  await signInStudent(learner);
  const quizzes = learner.locator('#student-space-content');
  await expect(quizzes).toContainText('اختبار تكاملي تجريبي');
  await expect(quizzes.locator('[data-sp-action="assessment"]')).toBeVisible();
  await quizzes.locator('[data-sp-action="assessment"]').click();
  const exam = learner.locator('#sp-dialog');
  await expect(exam).toContainText('Quel organite réalise la respiration cellulaire');
  await expect(exam).not.toContainText('La mitochondrie participe');
  await expect(exam).not.toContainText('ADN porte l’information');
  for (let i = 0; i < questions.length; i++) {
    await exam.locator('input[name="sp-answer"][value="0"]').check();
    if (i < questions.length - 1) await exam.locator('[data-exam-next]').click();
  }
  await exam.locator('[data-exam-finish]').click();
  await expect(exam).toContainText('3 / 3');
  await admin.locator('#learning-results-refresh').click();
  await expect(admin.locator('#learning-results-list')).toContainText('اختبار تكاملي تجريبي');
  await expect(admin.locator('#learning-results-list')).toContainText('3 / 3');
  const state = await admin.evaluate(() => window.__learningFixture.snapshot());
  expect(state.attempts).toHaveLength(1);
  expect(state.attempts[0].submitted_at).toBeTruthy();
});

test('a published assessment for another track is not shown to the learner', async ({ context }) => {
  const admin = await context.newPage();
  const learner = await context.newPage();
  await prepare(admin);
  await prepare(learner);
  await createPublishedAssessment(admin, '2BACSVT');
  await signInStudent(learner, true);
  await expect(learner.locator('#student-space-content')).not.toContainText('اختبار تكاملي تجريبي');
  const state = await learner.evaluate(() => window.__learningFixture.snapshot());
  expect(state.attempts).toHaveLength(0);
});

test('deleting a learner note uses the non-blocking confirmation dialog and preserves the record until confirmed', async ({ page }) => {
  await prepare(page);
  await page.goto('/index.html#student-space');
  await page.locator('#gs-l-email').fill('student@fixture.invalid');
  await page.locator('#gs-l-pwd').fill('fixture-password');
  await page.locator('form[data-form="login"] button[type="submit"]').click();
  await expect.poll(() => page.evaluate(() => window.StudentAccount?.getSyncStatus().phase)).toBe('ready');
  await expect(page.locator('#student-space-content .gs-learning-platform')).toBeVisible();

  await page.locator('#student-space-content .sp-nav [data-sp-route="notes"]').click();
  await page.locator('#student-space-content [data-sp-action="note"]').first().click();
  await page.locator('#sp-record-title').fill('ملاحظة للحذف التجريبي');
  await page.locator('#sp-record-body').fill('نص الملاحظة قبل الحذف');
  await page.locator('#sp-record-form button[type="submit"]').click();
  await expect.poll(() => page.evaluate(() => (window.StudentSpace.getProfileData(window.StudentAccount.activeProfileId()).notes || []).length)).toBe(1);

  await page.locator('#student-space-content [data-sp-action="note"][data-id]').first().click();
  await page.locator('#sp-dialog [data-record-delete]').click();
  const confirmDialog = page.locator('dialog.gosvt-audit-dialog');
  await expect(confirmDialog).toBeVisible();
  await expect(confirmDialog).toContainText('تأكيد الحذف');
  expect(await page.evaluate(() => (window.StudentSpace.getProfileData(window.StudentAccount.activeProfileId()).notes || []).length)).toBe(1);

  await confirmDialog.locator('.gosvt-audit-dialog-cancel').click();
  await expect(confirmDialog).toHaveCount(0);
  expect(await page.evaluate(() => (window.StudentSpace.getProfileData(window.StudentAccount.activeProfileId()).notes || []).length)).toBe(1);

  await page.locator('#sp-dialog [data-record-delete]').click();
  await expect(confirmDialog).toBeVisible();
  await confirmDialog.locator('.gosvt-audit-dialog-confirm').click();
  await expect(confirmDialog).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => (window.StudentSpace.getProfileData(window.StudentAccount.activeProfileId()).notes || []).length)).toBe(0);
  await expect(page.locator('#sp-dialog')).not.toBeVisible();
});

test('quizzes link back to their lesson and the dashboard recommends a practice', async ({ page }) => {
  await prepare(page);
  await page.goto('/index.html#student-space');
  await page.locator('#gs-l-email').fill('student@fixture.invalid');
  await page.locator('#gs-l-pwd').fill('fixture-password');
  await page.locator('form[data-form="login"] button[type="submit"]').click();
  await expect.poll(() => page.evaluate(() => window.StudentAccount?.getSyncStatus().phase)).toBe('ready');
  const workspace = page.locator('#student-space-content');
  await expect(workspace.locator('.gs-learning-platform')).toBeVisible();

  const dashboardRecommendation = workspace.locator('.sp-panel').filter({ hasText: 'اختبار صغير، فهم أعمق' });
  await expect(dashboardRecommendation).toContainText('لم تجرّب هذا التدريب بعد');
  await dashboardRecommendation.locator('[data-sp-action="practice"]').click();
  const exam = page.locator('#sp-dialog');
  await expect(exam.locator('[data-exam-finish]')).toBeVisible();
  await exam.locator('[data-sp-close]').click();

  await workspace.locator('.sp-nav [data-sp-route="quizzes"]').click();
  const firstCard = workspace.locator('.sp-assessment-card').filter({ hasText: 'مرتبط بدرس' }).first();
  await expect(firstCard).toBeVisible();
  await expect(firstCard).toContainText('فتح الدرس');
  await firstCard.locator('[data-sp-action="open"]').click();
  await expect(page.locator('#sp-dialog')).toContainText('أنهيت هذا الدرس');
});

test('progress view shows an evidence-based mastery map for lessons, practice and labs', async ({ page }) => {
  await prepare(page);
  await page.goto('/index.html#student-space');
  await page.locator('#gs-l-email').fill('student@fixture.invalid');
  await page.locator('#gs-l-pwd').fill('fixture-password');
  await page.locator('form[data-form="login"] button[type="submit"]').click();
  await expect.poll(() => page.evaluate(() => window.StudentAccount?.getSyncStatus().phase)).toBe('ready');
  const workspace = page.locator('#student-space-content');
  await expect(workspace.locator('.gs-learning-platform')).toBeVisible();
  await workspace.locator('.sp-nav [data-sp-route="progress"]').click();

  const panel = workspace.locator('.sp-mastery-panel');
  await expect(panel).toBeVisible();
  await expect(panel.locator('[data-mastery-course]')).toHaveCount(2);
  await expect(panel).toContainText('0 / 2 متقن');
  const energy = panel.locator('[data-mastery-course]').filter({ hasText: 'التفاعلات المسؤولة عن تحرير الطاقة' });
  await expect(energy).toHaveAttribute('data-mastery-state', 'not-started');
  await expect(energy).toContainText('الدرس: لم يكتمل');
  await expect(energy).toContainText('التدريب: لم يبدأ');
  await expect(energy.locator('[data-sp-action="practice"]')).toBeVisible();
  await expect(energy.locator('[data-mastery-lab="guided:enzyme"]')).toHaveAttribute('data-id', 'enzyme');

  await energy.locator('[data-sp-action="open"]').click();
  const dialog = page.locator('#sp-dialog');
  await expect(dialog).toContainText('التفاعلات المسؤولة عن تحرير الطاقة');
  await dialog.locator('[data-sp-action="complete"]').click();
  await dialog.locator('[data-sp-close]').click();
  await expect(energy).toHaveAttribute('data-mastery-state', 'in-progress');
  await expect(energy).toContainText('الدرس: مكتمل');
  await expect(energy).toContainText('اختبر فهمك بتدريب قصير مرتبط بالدرس');
});

test('mastery map includes interactive private lessons and completed lab station evidence', async ({ page }) => {
  await prepare(page);
  await page.goto('/offline.html');
  await page.evaluate(() => {
    localStorage.setItem('gosvt-learning-fixture-v1', JSON.stringify({
      assessments: [], questions: [], attempts: [],
      events: [{
        id: '44444444-4444-4444-8444-444444444470',
        student_id: '20000000-0000-4000-8000-000000000002',
        event_kind: 'lab',
        resource_key: 'laboratory:enzyme-factors-lab',
        payload: { station: 'enzyme-factors-lab', source: 'laboratory', kind: 'station-completion' },
        occurred_at: new Date().toISOString()
      }],
      privateLessons: [{
        id: '30000000-0000-4000-8000-000000000001',
        title: 'التفاعلات المسؤولة عن تحرير الطاقة: نسخة تفاعلية',
        description: 'درس تفاعلي تجريبي داخل مسار التلميذ.',
        study_level: '2BAC',
        study_track: '2BACSVT',
        language: 'ar',
        is_published: true
      }]
    }));
  });
  await page.goto('/index.html#student-space');
  await page.locator('#gs-l-email').fill('student@fixture.invalid');
  await page.locator('#gs-l-pwd').fill('fixture-password');
  await page.locator('form[data-form="login"] button[type="submit"]').click();
  await expect.poll(() => page.evaluate(() => window.StudentAccount?.getSyncStatus().phase)).toBe('ready');
  const workspace = page.locator('#student-space-content');
  await expect(workspace.locator('.gs-learning-platform')).toBeVisible();
  await workspace.locator('.sp-nav [data-sp-route="progress"]').click();

  const panel = workspace.locator('.sp-mastery-panel');
  await expect(panel.locator('[data-mastery-course]')).toHaveCount(3);
  const energy = panel.locator('[data-mastery-course]:not([data-mastery-course^="private-lesson:"])').filter({ hasText: 'التفاعلات المسؤولة عن تحرير الطاقة' });
  await expect(energy).toHaveAttribute('data-mastery-state', 'in-progress');
  await expect(energy).toContainText('المختبر: 1 من 3 وحدة مكتملة');
  const privateLesson = panel.locator('[data-mastery-course="private-lesson:30000000-0000-4000-8000-000000000001"]');
  await expect(privateLesson).toBeVisible();
  await expect(privateLesson).toContainText('التفاعلات المسؤولة عن تحرير الطاقة: نسخة تفاعلية');
  await expect(privateLesson).toContainText('المختبر: 1 من 3 وحدة مكتملة');
  await expect(energy.locator('[data-mastery-lab="guided:enzyme"]')).toHaveAttribute('data-id', 'enzyme');
});

test('finishing practice with unanswered questions uses the shared confirmation dialog', async ({ page }) => {
  await prepare(page);
  await page.goto('/index.html#student-space');
  await page.locator('#gs-l-email').fill('student@fixture.invalid');
  await page.locator('#gs-l-pwd').fill('fixture-password');
  await page.locator('form[data-form="login"] button[type="submit"]').click();
  await expect.poll(() => page.evaluate(() => window.StudentAccount?.getSyncStatus().phase)).toBe('ready');
  const workspace = page.locator('#student-space-content');
  await workspace.locator('.sp-nav [data-sp-route="quizzes"]').click();
  const firstCard = workspace.locator('.sp-assessment-card').filter({ hasText: 'أسئلة' }).first();
  await firstCard.locator('[data-sp-action="practice"]').click();

  const exam = page.locator('#sp-dialog');
  await expect(exam.locator('input[name="sp-answer"][value="0"]')).toBeVisible();
  await exam.locator('input[name="sp-answer"][value="0"]').check();
  await exam.locator('[data-exam-finish]').click();

  const confirmDialog = page.locator('dialog.gosvt-audit-dialog');
  await expect(confirmDialog).toBeVisible();
  await expect(confirmDialog).toContainText('تأكيد إنهاء المحاولة');
  await expect(confirmDialog).toContainText('دون إجابة');
  await confirmDialog.locator('.gosvt-audit-dialog-cancel').click();
  await expect(confirmDialog).toHaveCount(0);
  await expect(exam.locator('[data-exam-finish]')).toBeVisible();

  await exam.locator('[data-exam-finish]').click();
  await expect(confirmDialog).toBeVisible();
  await confirmDialog.locator('.gosvt-audit-dialog-confirm').click();
  await expect(confirmDialog).toHaveCount(0);
  await expect(exam.locator('[data-result-close]')).toBeVisible();
  await expect(exam).toContainText('نتيجة تدريب ذاتي');
});

test('saved practice attempts produce per-question review insights in the progress view', async ({ page }) => {
  await prepare(page);
  await page.goto('/index.html#student-space');
  await page.locator('#gs-l-email').fill('student@fixture.invalid');
  await page.locator('#gs-l-pwd').fill('fixture-password');
  await page.locator('form[data-form="login"] button[type="submit"]').click();
  await expect.poll(() => page.evaluate(() => window.StudentAccount?.getSyncStatus().phase)).toBe('ready');
  const workspace = page.locator('#student-space-content');
  await workspace.locator('.sp-nav [data-sp-route="quizzes"]').click();
  const practiceCard = workspace.locator('.sp-assessment-card').filter({ has: page.locator('[data-sp-action="practice"]') }).first();
  await expect(practiceCard).toBeVisible();
  await practiceCard.locator('[data-sp-action="practice"]').click();

  const exam = page.locator('#sp-dialog');
  await expect(exam.locator('input[name="sp-answer"][value="0"]')).toBeVisible();
  await exam.locator('input[name="sp-answer"][value="0"]').check();
  await exam.locator('[data-exam-finish]').click();
  const confirmDialog = page.locator('dialog.gosvt-audit-dialog');
  await expect(confirmDialog).toBeVisible();
  await confirmDialog.locator('.gosvt-audit-dialog-confirm').click();
  await expect(confirmDialog).toHaveCount(0);
  await expect(exam.locator('[data-result-close]')).toBeVisible();
  await exam.locator('[data-result-close]').click();

  await workspace.locator('.sp-nav [data-sp-route="progress"]').click();
  const panel = workspace.locator('.sp-insights-panel');
  await expect(panel).toBeVisible();
  await expect(panel).toContainText('قراءة أسئلتك بعد التدريب');
  await expect(panel).toContainText('تحتاج مراجعة');
  const unansweredReview = panel.locator('[data-insight-question][data-insight-state="review"]').filter({ hasText: 'لم تتم الإجابة' });
  await expect(unansweredReview.first()).toBeVisible();
  await expect(unansweredReview.first()).toContainText('آخر اختيار خاطئ');
  await expect(unansweredReview.first().locator('[data-sp-action="review-practice"]')).toBeVisible();

  await page.reload();
  await expect(page.locator('#student-space-content .gs-learning-platform')).toBeVisible();
  await page.locator('#student-space-content .sp-nav [data-sp-route="progress"]').click();
  const reloaded = page.locator('#student-space-content .sp-insights-panel');
  await expect(reloaded.locator('[data-insight-state="review"]').first()).toBeVisible();
  const reviewCount = Number((await reloaded.locator('.sp-insight-chip.is-review').innerText()).match(/\d+/)[0]);
  expect(reviewCount).toBeGreaterThan(0);
  await reloaded.locator('[data-insight-state="review"] [data-sp-action="review-practice"]').first().click();
  const focused = page.locator('#sp-dialog');
  await expect(focused).toContainText('مراجعة مركزة');
  await expect(focused.locator('.sp-question-nav button')).toHaveCount(reviewCount);
  await expect(focused.locator('[data-exam-finish]')).toBeVisible();
});

test('laboratory station progress persists locally and in the learner account and links back to the learning path', async ({ page }) => {
  await prepare(page);
  await page.goto('/index.html#student-space');
  await page.locator('#gs-l-email').fill('student@fixture.invalid');
  await page.locator('#gs-l-pwd').fill('fixture-password');
  await page.locator('form[data-form="login"] button[type="submit"]').click();
  await expect.poll(() => page.evaluate(() => window.StudentAccount?.getSyncStatus().phase)).toBe('ready');
  const workspace = page.locator('#student-space-content');
  await expect(workspace.locator('.gs-learning-platform')).toBeVisible();

  await workspace.locator('.sp-nav [data-sp-route="labs"]').click();
  await expect(workspace.locator('.sp-lab-stations .sp-lab-station')).toHaveCount(21);
  await expect(workspace.locator('.sp-lab-station[href="/laboratory.html#enzyme-factors-lab"]')).toBeVisible();

  await page.goto('/laboratory.html#enzyme-factors-lab');
  await expect(page.locator('[data-lab-progress]')).toBeVisible();
  await expect(page.locator('[data-lab-progress-count]')).toHaveText('0 / 21');
  const station = page.locator('#enzyme-factors-lab');
  const completeButton = station.locator('[data-lab-complete]');
  await expect(completeButton).toBeEnabled();
  const relatedLink = station.locator('.gs-lab-lesson-link');
  await expect(relatedLink).toHaveAttribute('href', '/index.html?view=library&q=' + encodeURIComponent('التفاعلات') + '#student-space');

  await station.locator('.gs-lab-section-heading h2').click();
  await expect(station.locator('[data-lab-state]')).toContainText('تمت الاستكشاف');
  await completeButton.click();
  await expect(completeButton).toHaveAttribute('aria-pressed', 'true');
  await expect(completeButton).toBeDisabled();
  await expect(page.locator('[data-lab-progress-count]')).toHaveText('1 / 21');
  await expect(page.locator('[data-lab-progress-status]')).toContainText('تم حفظ إنجاز المحطة');

  const studentId = '20000000-0000-4000-8000-000000000002';
  let state = await page.evaluate(() => window.__learningFixture.snapshot());
  expect(state.events).toHaveLength(1);
  expect(state.events[0]).toMatchObject({ student_id: studentId, event_kind: 'lab', resource_key: 'laboratory:enzyme-factors-lab' });
  const local = await page.evaluate(id => JSON.parse(localStorage.getItem('gosvt-laboratory-v1:' + id)), studentId);
  expect(local.stations['enzyme-factors-lab'].synced).toBe(true);
  expect(local.pending).toHaveLength(0);

  await page.reload();
  await expect(page.locator('#enzyme-factors-lab [data-lab-complete]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-lab-progress-count]')).toHaveText('1 / 21');
  state = await page.evaluate(() => window.__learningFixture.snapshot());
  expect(state.events).toHaveLength(1);

  await page.locator('#enzyme-factors-lab .gs-lab-lesson-link').click();
  await expect(page.locator('#student-space-content .gs-learning-platform')).toBeVisible();
  await expect(page.locator('#student-space-content .sp-breadcrumb b')).toHaveText('مكتبتي الدراسية');
  await expect(page.locator('#sp-global-search')).toHaveValue('التفاعلات');
  await expect(page.locator('#sp-main')).toContainText('التفاعلات المسؤولة عن تحرير الطاقة');

  await page.locator('#student-space-content .sp-nav [data-sp-route="progress"]').click();
  const labPanel = page.locator('#student-space-content .sp-lab-progress-panel');
  await expect(labPanel.locator('.sp-lab-station.is-done')).toHaveCount(1);
  await expect(labPanel).toContainText('محاكاة تأثير الحرارة ودرجة الحموضة على نشاط الإنزيم');
});

test('2BAC laboratory stations link to related summaries and open them in the student library', async ({ page }) => {
  await prepare(page);
  await signInStudent(page);

  await page.goto('/laboratory.html#dna-pairing-lab');
  const genetics = page.locator('#dna-pairing-lab');
  const geneticsLink = genetics.locator('.gs-lab-lesson-link');
  await expect(geneticsLink).toContainText('دروس مرتبطة');
  await expect(geneticsLink).toHaveAttribute('href', '/index.html?view=library&q=' + encodeURIComponent('وراث') + '#student-space');
  await geneticsLink.click();
  await expect(page.locator('#sp-global-search')).toHaveValue('وراث');
  await expect(page.locator('#sp-main')).toContainText('طبيعة الخبر الوراثي وآلية تعبيره');
  await expect(page.locator('#sp-main')).toContainText('ملخص وراثة الساكنة');

  await page.goto('/laboratory.html#enzyme-lab');
  await expect(page.locator('#enzyme-lab .gs-lab-lesson-link')).toHaveAttribute('href', '/index.html?view=library&q=' + encodeURIComponent('التفاعلات') + '#student-space');
  await page.goto('/laboratory.html#ecosystem-balance');
  await expect(page.locator('#ecosystem-balance .gs-lab-lesson-link')).toHaveAttribute('href', '/index.html?view=library&q=' + encodeURIComponent('التوازنات') + '#student-space');
});

test('library resources open their matching digital lab from the card and the resource dialog', async ({ page }) => {
  await prepare(page);
  await signInStudent(page);

  await page.locator('#sp-global-search').fill('طبيعة الخبر الوراثي');
  const card = page.locator('#sp-main .sp-course-card').filter({ hasText: 'طبيعة الخبر الوراثي وآلية تعبيره' }).first();
  await expect(card).toBeVisible();
  const labLink = card.locator('.sp-course-lab-link');
  await expect(labLink).toContainText('تجربة مرتبطة');
  await expect(labLink).toHaveAttribute('data-sp-action', 'lab');
  await expect(labLink).toHaveAttribute('data-id', 'genetics');
  await labLink.click();
  const dialog = page.locator('#sp-dialog');
  await expect(dialog.locator('#sp-lab-mother')).toBeVisible();
  await expect(dialog).toContainText('مختبر الوراثة');
  await dialog.locator('[data-sp-close]').click();

  await card.locator('[data-sp-action="open"]').click();
  const labPanel = dialog.locator('[data-resource-labs]');
  await expect(labPanel).toBeVisible();
  await expect(labPanel).toContainText('جرّب الفكرة في المختبر');
  await expect(labPanel).toContainText('مختبر الوراثة');
  await expect(labPanel.locator('[data-lab-resource="guided:genetics"]')).toHaveAttribute('data-sp-action', 'lab');
  await expect(labPanel.locator('[data-lab-resource="molecular:dna"]')).toHaveAttribute('href', '/student-molecular-lab.html?model=dna');
  await expect(labPanel.locator('[data-lab-station="genetics-lab"]')).toHaveAttribute('href', '/laboratory.html#genetics-lab');
  await expect(labPanel).toContainText('محطة:');
  await expect(card.locator('.sp-course-lab-link')).toHaveCount(1);
});

test('student space surfaces molecular and physiology completions from live lab notices and keeps them after reload', async ({ context }) => {
  const page = await context.newPage();
  await prepare(page);
  await page.goto('/index.html#student-space');
  await page.locator('#gs-l-email').fill('student@fixture.invalid');
  await page.locator('#gs-l-pwd').fill('fixture-password');
  await page.locator('form[data-form="login"] button[type="submit"]').click();
  await expect.poll(() => page.evaluate(() => window.StudentAccount?.getSyncStatus().phase)).toBe('ready');
  const workspace = page.locator('#student-space-content');
  await expect(workspace.locator('.gs-learning-platform')).toBeVisible();
  await workspace.locator('.sp-nav [data-sp-route="labs"]').click();

  const overview = workspace.locator('.sp-digital-labs');
  await expect(overview).toBeVisible();
  await expect(overview.locator('.sp-digital-lab')).toHaveCount(3);
  await expect(overview).toContainText('0 / 10 وحدات مكتملة');
  await expect(overview.locator('[data-lab-open="physiology"]')).toHaveAttribute('href', '/student-physiology-lab.html');
  await expect(overview.locator('[data-lab-open="molecular"]')).toHaveAttribute('href', '/student-molecular-lab.html');
  await expect(workspace.locator('.sp-lab-stations .sp-lab-station')).toHaveCount(21);

  const studentId = '20000000-0000-4000-8000-000000000002';
  const notifier = await context.newPage();
  await notifier.goto('/offline.html');
  async function publishNotice(event) {
    await notifier.evaluate(({ studentId, event }) => {
      localStorage.setItem('gosvt-laboratory-notice', JSON.stringify({ studentId, event, savedAt: Date.now() }));
    }, { studentId, event });
  }

  await publishNotice({
    id: '44444444-4444-4444-8444-444444444441',
    student_id: studentId,
    event_kind: 'lab',
    resource_key: 'molecular:plant',
    payload: { model: 'plant', source: 'molecular-lab', kind: 'model-complete', partsExplored: 6, totalParts: 6, language: 'ar' },
    occurred_at: new Date().toISOString()
  });
  const plantUnit = overview.locator('[data-lab-unit="molecular:plant"]');
  await expect(plantUnit).toHaveClass(/is-done/);
  await expect(overview).toContainText('1 / 10 وحدات مكتملة');

  await publishNotice({
    id: '44444444-4444-4444-8444-444444444442',
    student_id: studentId,
    event_kind: 'lab',
    resource_key: 'physiology:respiratory',
    payload: { source: 'untrusted-source', kind: 'journey-complete', stagesVisited: 4 },
    occurred_at: new Date().toISOString()
  });
  await expect(overview).toContainText('1 / 10 وحدات مكتملة');
  await expect(overview.locator('[data-lab-unit="physiology:respiratory"]')).not.toHaveClass(/is-done/);

  await publishNotice({
    id: '44444444-4444-4444-8444-444444444443',
    student_id: studentId,
    event_kind: 'lab',
    resource_key: 'physiology:digestive',
    payload: { system: 'digestive', source: 'physiology-lab', kind: 'quiz-complete', score: 3, total: 3, stagesVisited: 5, language: 'ar' },
    occurred_at: new Date().toISOString()
  });
  const digestiveUnit = overview.locator('[data-lab-unit="physiology:digestive"]');
  await expect(digestiveUnit).toHaveClass(/is-done/);
  await expect(digestiveUnit).toContainText('أفضل نتيجة 3/3');
  await expect(overview).toContainText('2 / 10 وحدات مكتملة');

  await workspace.locator('.sp-nav [data-sp-route="progress"]').click();
  const progressPanel = workspace.locator('.sp-digital-progress-panel');
  await expect(progressPanel).toBeVisible();
  await expect(progressPanel.locator('.sp-digital-progress-item')).toHaveCount(2);
  await expect(progressPanel).toContainText('الخلية النباتية');
  await expect(progressPanel).toContainText('الجهاز الهضمي');
  await expect(progressPanel).toContainText('أفضل نتيجة 3/3');
  await expect(workspace.locator('.sp-lab-progress-panel')).toBeVisible();
  await notifier.close();

  await page.reload();
  await expect(workspace.locator('.gs-learning-platform')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.StudentAccount?.getSyncStatus().phase)).toBe('ready');
  await workspace.locator('.sp-nav [data-sp-route="progress"]').click();
  const reloadedPanel = workspace.locator('.sp-digital-progress-panel');
  await expect(reloadedPanel.locator('.sp-digital-progress-item')).toHaveCount(2);
  await expect(reloadedPanel).toContainText('الخلية النباتية');
});

test('guided experiment completion is counted after three distinct trials and survives reload', async ({ context }) => {
  const page = await context.newPage();
  await prepare(page);
  await page.goto('/index.html#student-space');
  await page.locator('#gs-l-email').fill('student@fixture.invalid');
  await page.locator('#gs-l-pwd').fill('fixture-password');
  await page.locator('form[data-form="login"] button[type="submit"]').click();
  await expect.poll(() => page.evaluate(() => window.StudentAccount?.getSyncStatus().phase)).toBe('ready');
  const workspace = page.locator('#student-space-content');
  await expect(workspace.locator('.gs-learning-platform')).toBeVisible();
  await workspace.locator('.sp-nav [data-sp-route="labs"]').click();

  const overview = workspace.locator('.sp-digital-labs');
  await expect(overview).toContainText('0 / 10 وحدات مكتملة');
  const geneticsUnit = overview.locator('[data-lab-unit="guided:genetics"]');
  await expect(geneticsUnit).not.toHaveClass(/is-done/);
  await expect(geneticsUnit.locator('[data-lab-related]')).toContainText('الخبر الوراثي');
  await expect(geneticsUnit.locator('[data-lab-related]')).toContainText('مختبر الوراثة');

  await overview.locator('[data-lab-open="guided:genetics"]').click();
  const dialog = page.locator('#sp-dialog');
  await expect(dialog).toContainText('مختبر الوراثة');
  const record = dialog.locator('[data-lab-record]');
  const rows = dialog.locator('[data-lab-table] tbody tr');

  await record.click();
  await expect(rows).toHaveCount(1);
  await dialog.locator('#sp-lab-father').selectOption('AA');
  await expect(record).toBeEnabled();
  await record.click();
  await expect(rows).toHaveCount(2);
  await dialog.locator('#sp-lab-father').selectOption('Aa');
  await expect(record).toBeDisabled();
  await expect(rows).toHaveCount(2);
  await expect(overview).toContainText('0 / 10 وحدات مكتملة');
  await expect(dialog.locator('[data-lab-check]')).toHaveCount(0);
  await dialog.locator('#sp-lab-father').selectOption('AA');
  await dialog.locator('#sp-lab-mother').selectOption('aa');
  await expect(record).toBeEnabled();
  await record.click();
  await expect(rows).toHaveCount(3);

  const labCheck = dialog.locator('[data-lab-check]');
  await expect(labCheck).toBeVisible();
  await labCheck.locator('[data-lab-check-option="0"]').click();
  await expect(labCheck).toContainText('إجابة صحيحة');
  await expect.poll(() => page.evaluate(() => window.__learningFixture.snapshot().events.some(event => event.resource_key === 'lab:genetics' && event.payload?.source === 'guided-check' && event.payload?.correct === true))).toBe(true);

  await expect(geneticsUnit).toHaveClass(/is-done/);
  await expect(geneticsUnit).toContainText('3/3 حالات');
  await expect(overview).toContainText('1 / 10 وحدات مكتملة');
  await dialog.locator('[data-sp-close]').click();

  await workspace.locator('.sp-nav [data-sp-route="progress"]').click();
  const progressPanel = workspace.locator('.sp-digital-progress-panel');
  const progressItem = progressPanel.locator('[data-lab-progress-unit="guided:genetics"]');
  await expect(progressItem).toBeVisible();
  await expect(progressItem).toHaveAttribute('data-sp-action', 'lab');
  await expect(progressItem).toHaveAttribute('data-id', 'genetics');
  await expect(progressItem).toContainText('3/3 حالات');
  await expect.poll(() => page.evaluate(() => window.__learningFixture.snapshot().events.length)).toBeGreaterThanOrEqual(3);

  await page.reload();
  await expect(workspace.locator('.gs-learning-platform')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.StudentAccount?.getSyncStatus().phase)).toBe('ready');
  await workspace.locator('.sp-nav [data-sp-route="progress"]').click();
  const reloadedPanel = workspace.locator('.sp-digital-progress-panel');
  await expect(reloadedPanel.locator('[data-lab-progress-unit="guided:genetics"]')).toBeVisible();
  await expect(reloadedPanel.locator('[data-lab-progress-unit="guided:genetics"]')).toContainText('3/3 حالات');
  await expect(reloadedPanel.locator('[data-lab-progress-unit="guided:genetics"]')).toContainText('فهم متحقق');
  await workspace.locator('.sp-nav [data-sp-route="labs"]').click();
  const reloadedGenetics = workspace.locator('.sp-digital-labs [data-lab-open="guided:genetics"]');
  await reloadedGenetics.click();
  const restoredCheck = page.locator('#sp-dialog [data-lab-check]');
  await expect(restoredCheck).toBeVisible();
  await expect(restoredCheck).toContainText('إجابة صحيحة');
  await expect(restoredCheck.locator('[data-lab-check-option="0"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#sp-dialog [data-sp-close]').click();
  await expect(workspace.locator('.sp-lab-card').filter({ hasText: 'مختبر الوراثة' })).toContainText('3 حالة مسجّلة');
});

test('enzyme experiment records distinct states, checks understanding and appears in the unified overview', async ({ context }) => {
  const page = await context.newPage();
  await prepare(page);
  await page.goto('/index.html#student-space');
  await page.locator('#gs-l-email').fill('student@fixture.invalid');
  await page.locator('#gs-l-pwd').fill('fixture-password');
  await page.locator('form[data-form="login"] button[type="submit"]').click();
  await expect.poll(() => page.evaluate(() => window.StudentAccount?.getSyncStatus().phase)).toBe('ready');
  const workspace = page.locator('#student-space-content');
  await expect(workspace.locator('.gs-learning-platform')).toBeVisible();
  await workspace.locator('.sp-nav [data-sp-route="labs"]').click();

  const overview = workspace.locator('.sp-digital-labs');
  await expect(overview).toContainText('0 / 10 وحدات مكتملة');
  const enzymeUnit = overview.locator('[data-lab-unit="guided:enzyme"]');
  await expect(enzymeUnit).toBeVisible();
  await expect(enzymeUnit).not.toHaveClass(/is-done/);
  await expect(enzymeUnit.locator('[data-lab-related]')).toContainText('محاكاة تأثير الحرارة');

  await overview.locator('[data-lab-open="guided:enzyme"]').click();
  const dialog = page.locator('#sp-dialog');
  await expect(dialog).toContainText('مختبر الإنزيمات');
  await expect(dialog.locator('#sp-lab-temperature')).toHaveValue('37');
  await expect(dialog.locator('#sp-lab-ph')).toHaveValue('7');
  await expect(dialog.locator('#sp-lab-substrate')).toHaveValue('60');
  const record = dialog.locator('[data-lab-record]');
  const rows = dialog.locator('[data-lab-table] tbody tr');
  await record.click();
  await expect(rows).toHaveCount(1);

  const setRange = async (selector, value) => {
    await dialog.locator(selector).evaluate((el, next) => {
      el.value = String(next);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, value);
  };
  await setRange('#sp-lab-temperature', 60);
  await expect(record).toBeEnabled();
  await record.click();
  await expect(rows).toHaveCount(2);
  await setRange('#sp-lab-ph', 2);
  await expect(record).toBeEnabled();
  await record.click();
  await expect(rows).toHaveCount(3);
  await expect(dialog.locator('[data-lab-table] thead')).toContainText('pH');

  const labCheck = dialog.locator('[data-lab-check]');
  await expect(labCheck).toBeVisible();
  await labCheck.locator('[data-lab-check-option="1"]').click();
  await expect(labCheck).toContainText('إجابة صحيحة');
  await expect.poll(() => page.evaluate(() => window.__learningFixture.snapshot().events.some(event => event.resource_key === 'lab:enzyme' && event.payload?.source === 'guided-check' && event.payload?.correct === true))).toBe(true);
  await expect(enzymeUnit).toHaveClass(/is-done/);
  await expect(enzymeUnit).toContainText('3/3 حالات');
  await expect(enzymeUnit).toContainText('فهم متحقق');
  await expect(overview).toContainText('1 / 10 وحدات مكتملة');
});

test('glycemia experiment records distinct states, checks understanding and appears in the unified overview', async ({ context }) => {
  const page = await context.newPage();
  await prepare(page);
  await page.goto('/index.html#student-space');
  await page.locator('#gs-l-email').fill('student@fixture.invalid');
  await page.locator('#gs-l-pwd').fill('fixture-password');
  await page.locator('form[data-form="login"] button[type="submit"]').click();
  await expect.poll(() => page.evaluate(() => window.StudentAccount?.getSyncStatus().phase)).toBe('ready');
  const workspace = page.locator('#student-space-content');
  await expect(workspace.locator('.gs-learning-platform')).toBeVisible();
  await workspace.locator('.sp-nav [data-sp-route="labs"]').click();

  const overview = workspace.locator('.sp-digital-labs');
  await expect(overview).toContainText('0 / 10 وحدات مكتملة');
  const glycemiaUnit = overview.locator('[data-lab-unit="guided:glycemia"]');
  await expect(glycemiaUnit).toBeVisible();
  await expect(glycemiaUnit).not.toHaveClass(/is-done/);
  await expect(glycemiaUnit).toContainText('3 حالات');

  await overview.locator('[data-lab-open="guided:glycemia"]').click();
  const dialog = page.locator('#sp-dialog');
  await expect(dialog).toContainText('مختبر تنظيم تحلون الدم');
  await expect(dialog.locator('#sp-lab-glucose')).toHaveValue('1.4');
  await expect(dialog.locator('#sp-lab-insulin')).toHaveValue('20');
  await expect(dialog.locator('#sp-lab-glucagon')).toHaveValue('20');
  const record = dialog.locator('[data-lab-record]');
  const rows = dialog.locator('[data-lab-table] tbody tr');
  await record.click();
  await expect(rows).toHaveCount(1);

  const setRange = async (selector, value) => {
    await dialog.locator(selector).evaluate((el, next) => {
      el.value = String(next);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, value);
  };
  await setRange('#sp-lab-glucose', 1.8);
  await expect(record).toBeEnabled();
  await record.click();
  await expect(rows).toHaveCount(2);
  await setRange('#sp-lab-glucose', 1.4);
  await setRange('#sp-lab-insulin', 80);
  await expect(record).toBeEnabled();
  await record.click();
  await expect(rows).toHaveCount(3);
  await expect(dialog.locator('[data-lab-table] thead')).toContainText('الغلوكاغون');
  await expect(dialog.locator('[data-lab-table] tbody')).toContainText('1.8 g/L');

  const labCheck = dialog.locator('[data-lab-check]');
  await expect(labCheck).toBeVisible();
  await labCheck.locator('[data-lab-check-option="1"]').click();
  await expect(labCheck).toContainText('إجابة صحيحة');
  await expect.poll(() => page.evaluate(() => window.__learningFixture.snapshot().events.some(event => event.resource_key === 'lab:glycemia' && event.payload?.source === 'guided-check' && event.payload?.correct === true))).toBe(true);
  await expect(glycemiaUnit).toHaveClass(/is-done/);
  await expect(glycemiaUnit).toContainText('3/3 حالات');
  await expect(glycemiaUnit).toContainText('فهم متحقق');
  await expect(overview).toContainText('1 / 10 وحدات مكتملة');
});

test('lab completions older than thirty days remain visible in the student overview', async ({ context }) => {
  const page = await context.newPage();
  await prepare(page);
  await page.goto('/offline.html');
  await page.evaluate(() => {
    localStorage.setItem('gosvt-learning-fixture-v1', JSON.stringify({
      assessments: [], questions: [], attempts: [],
      events: [{
        id: '44444444-4444-4444-8444-444444444450',
        student_id: '20000000-0000-4000-8000-000000000002',
        event_kind: 'lab',
        resource_key: 'physiology:digestive',
        payload: { system: 'digestive', source: 'physiology-lab', kind: 'journey-complete', stagesVisited: 5, language: 'ar' },
        occurred_at: '2026-01-15T10:00:00.000Z'
      }]
    }));
  });
  await page.goto('/index.html#student-space');
  await page.locator('#gs-l-email').fill('student@fixture.invalid');
  await page.locator('#gs-l-pwd').fill('fixture-password');
  await page.locator('form[data-form="login"] button[type="submit"]').click();
  await expect.poll(() => page.evaluate(() => window.StudentAccount?.getSyncStatus().phase)).toBe('ready');
  const workspace = page.locator('#student-space-content');
  await expect(workspace.locator('.gs-learning-platform')).toBeVisible();
  await workspace.locator('.sp-nav [data-sp-route="labs"]').click();
  const overview = workspace.locator('.sp-digital-labs');
  await expect(overview).toContainText('1 / 10 وحدات مكتملة');
  await expect(overview.locator('[data-lab-unit="physiology:digestive"]')).toHaveClass(/is-done/);
});

test('laboratory station progress appears in the unified digital lab overview', async ({ context }) => {
  const page = await context.newPage();
  await prepare(page);
  await page.goto('/offline.html');
  await page.evaluate(() => {
    localStorage.setItem('gosvt-learning-fixture-v1', JSON.stringify({
      assessments: [], questions: [], attempts: [],
      events: [{
        id: '44444444-4444-4444-8444-444444444460',
        student_id: '20000000-0000-4000-8000-000000000002',
        event_kind: 'lab',
        resource_key: 'laboratory:enzyme-factors-lab',
        payload: { station: 'enzyme-factors-lab', source: 'laboratory', kind: 'station-completion' },
        occurred_at: new Date().toISOString()
      }]
    }));
  });
  await page.goto('/index.html#student-space');
  await page.locator('#gs-l-email').fill('student@fixture.invalid');
  await page.locator('#gs-l-pwd').fill('fixture-password');
  await page.locator('form[data-form="login"] button[type="submit"]').click();
  await expect.poll(() => page.evaluate(() => window.StudentAccount?.getSyncStatus().phase)).toBe('ready');
  const workspace = page.locator('#student-space-content');
  await expect(workspace.locator('.gs-learning-platform')).toBeVisible();
  await workspace.locator('.sp-nav [data-sp-route="labs"]').click();
  const overview = workspace.locator('.sp-digital-labs');
  const stationsSummary = overview.locator('[data-lab-stations-summary]');
  await expect(stationsSummary).toBeVisible();
  await expect(stationsSummary).toContainText('1 / 21 محطة منجزة');
  await expect(stationsSummary.locator('[data-lab-open="laboratory"]')).toHaveAttribute('href', '/laboratory.html');

  await workspace.locator('.sp-nav [data-sp-route="progress"]').click();
  const progressPanel = workspace.locator('.sp-digital-progress-panel');
  await expect(progressPanel.locator('[data-lab-stations-progress]')).toContainText('1 / 21 محطة منجزة');
});

test('cached catalog and saved lab progress are restored in a new session when the catalog refresh is offline', async ({ context }) => {
  const page = await context.newPage();
  await prepare(page);
  await offlineCatalog(page);
  await page.goto('/offline.html');
  await page.evaluate(() => {
    localStorage.setItem('gosvt-learning-fixture-v1', JSON.stringify({
      assessments: [],
      questions: [],
      attempts: [{
        id: 'fixture-attempt-previous-session',
        student_id: '20000000-0000-4000-8000-000000000002',
        assessment_id: 'fixture-assessment',
        title_snapshot: 'اختبار محفوظ من جلسة سابقة',
        started_at: '2026-12-29T10:00:00.000Z',
        submitted_at: '2026-12-29T10:10:00.000Z',
        score: 2,
        max_score: 3
      }],
      events: []
    }));
    localStorage.setItem('gosvt-platform-catalog-v1', JSON.stringify({
      savedAt: Date.now(),
      resources: [{
        id: 'cached-resume',
        path: '/resumes/arabe/2BAC/2BACSVT/cached-resume.pdf',
        type: 'resumes',
        language: 'arabe',
        level: '2BAC',
        tracks: ['2BACSVT'],
        title: 'ملخص محفوظ للمراجعة',
        scope: 'track'
      }]
    }));
  });

  await page.goto('/index.html#student-space');
  await page.locator('#gs-l-email').fill('student@fixture.invalid');
  await page.locator('#gs-l-pwd').fill('fixture-password');
  await page.locator('form[data-form="login"] button[type="submit"]').click();
  await expect.poll(() => page.evaluate(() => window.StudentAccount?.getSyncStatus().phase)).toBe('ready');
  const workspace = page.locator('#student-space-content');
  await expect(workspace.locator('.gs-learning-platform')).toBeVisible();
  await workspace.locator('.sp-nav [data-sp-route="library"]').click();
  await expect(workspace.locator('.sp-course-card').filter({ hasText: 'ملخص محفوظ للمراجعة' })).toBeVisible();

  await page.goto('/student-physiology-lab.html');
  await expect(page.locator('#save-status')).toContainText('محفوظ في حسابك');
  for (let i = 0; i < 4; i += 1) await page.locator('#next').click();
  const options = page.locator('#quiz-options .quiz-option');
  await options.nth(0).click();
  await page.locator('#quiz-next').click();
  await options.nth(1).click();
  await page.locator('#quiz-next').click();
  await options.nth(2).click();
  await page.locator('#quiz-next').click();
  await expect(page.locator('#quiz-best')).toContainText('3 من 3');
  await expect.poll(() => page.evaluate(() => window.__learningFixture.snapshot().events.some(event => event.resource_key === 'physiology:digestive' && event.payload?.kind === 'quiz-complete' && event.payload?.score === 3))).toBe(true);

  const nextSession = await context.newPage();
  await prepare(nextSession);
  await offlineCatalog(nextSession);
  await nextSession.goto('/index.html#student-space');
  await nextSession.locator('#gs-l-email').fill('student@fixture.invalid');
  await nextSession.locator('#gs-l-pwd').fill('fixture-password');
  await nextSession.locator('form[data-form="login"] button[type="submit"]').click();
  await expect.poll(() => nextSession.evaluate(() => window.StudentAccount?.getSyncStatus().phase)).toBe('ready');
  const restored = nextSession.locator('#student-space-content');
  await expect(restored.locator('.gs-learning-platform')).toBeVisible();
  await restored.locator('.sp-nav [data-sp-route="library"]').click();
  await expect(restored.locator('.sp-course-card').filter({ hasText: 'ملخص محفوظ للمراجعة' })).toBeVisible();
  await restored.locator('.sp-nav [data-sp-route="progress"]').click();
  const digitalProgress = restored.locator('.sp-digital-progress-panel');
  await expect(digitalProgress).toContainText('الجهاز الهضمي');
  await expect(digitalProgress).toContainText('أفضل نتيجة 3/3');
  const restoredHistory = restored.locator('.sp-table').filter({ hasText: 'اختبار محفوظ من جلسة سابقة' });
  await expect(restoredHistory).toContainText('67%');
  await expect(restoredHistory).toContainText('خادمي');
  await restored.locator('[data-sp-action="cloud"]').click();
  await expect(nextSession.locator('#sp-dialog')).toContainText('بعض الخدمات غير متاحة');
});
