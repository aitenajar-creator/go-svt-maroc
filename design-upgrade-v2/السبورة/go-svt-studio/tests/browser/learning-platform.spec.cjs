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


test('server assessment starts and syncs answers when platform localStorage writes fail', async ({ context }) => {
  const admin = await context.newPage();
  const learner = await context.newPage();
  await prepare(admin);
  await prepare(learner);
  await learner.addInitScript(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (String(key).startsWith('gosvt-platform-v1:')) throw new DOMException('Quota exceeded', 'QuotaExceededError');
      return original.call(this, key, value);
    };
  });
  await createPublishedAssessment(admin);
  await signInStudent(learner);
  const quizzes = learner.locator('#student-space-content');
  await quizzes.locator('[data-sp-action="assessment"]').click();
  const exam = learner.locator('#sp-dialog');
  await expect(exam).toContainText('Quel organite réalise la respiration cellulaire');
  await exam.locator('input[name="sp-answer"][value="0"]').check();
  await expect.poll(async () => {
    const state = await learner.evaluate(() => window.__learningFixture.snapshot());
    return state.attempts[0]?.answers?.[state.questions[0]?.id];
  }).toBe(0);
  await expect(exam.locator('[data-exam-save]')).toContainText('تمت مزامنة الإجابات مع الخادم');

  // The browser copy is unavailable, but the server still owns the active attempt.
  // Reopening the same published assessment must recover that attempt and its saved answer.
  await learner.reload();
  await signInStudent(learner);
  await learner.setViewportSize({ width: 375, height: 740 });
  await learner.locator('#student-space-content [data-sp-action="assessment"]').click();
  const resumed = learner.locator('#sp-dialog');
  await expect(resumed).toContainText('Quel organite réalise la respiration cellulaire');
  await expect(resumed.locator('input[name="sp-answer"][value="0"]')).toBeChecked();
});

test('fixture enforces expected student, sequence conflicts and server deadline semantics', async ({ context }) => {
  const admin = await context.newPage();
  const learner = await context.newPage();
  await prepare(admin);
  await prepare(learner);
  await createPublishedAssessment(admin);
  await signInStudent(learner);
  await learner.setViewportSize({ width: 375, height: 740 });
  await learner.locator('#student-space-content [data-sp-action="assessment"]').click();
  const state = await learner.evaluate(async () => {
    const attempt = window.__learningFixture.snapshot().attempts[0];
    const qid = attempt.question_snapshot[0].id;
    const denied = await window.supabaseClient.rpc('gosvt_platform_save_answers', {
      p_attempt_id: attempt.id, p_answers: { [qid]: 0 }, p_sequence: 1,
      p_expected_student: '00000000-0000-4000-8000-000000000000'
    });
    await window.supabaseClient.rpc('gosvt_platform_save_answers', {
      p_attempt_id: attempt.id, p_answers: { [qid]: 0 }, p_sequence: 1,
      p_expected_student: '20000000-0000-4000-8000-000000000002'
    });
    const conflict = await window.supabaseClient.rpc('gosvt_platform_save_answers', {
      p_attempt_id: attempt.id, p_answers: { [qid]: 1 }, p_sequence: 1,
      p_expected_student: '20000000-0000-4000-8000-000000000002'
    });
    window.__learningFixture.expireActiveAttempt();
    const lateSave = await window.supabaseClient.rpc('gosvt_platform_save_answers', {
      p_attempt_id: attempt.id, p_answers: { [qid]: 1 }, p_sequence: 2,
      p_expected_student: '20000000-0000-4000-8000-000000000002'
    });
    const submitted = await window.supabaseClient.rpc('gosvt_platform_submit_assessment', {
      p_attempt_id: attempt.id, p_answers: { [qid]: 1 }, p_sequence: 2,
      p_expected_student: '20000000-0000-4000-8000-000000000002'
    });
    const finalAttempt = window.__learningFixture.snapshot().attempts[0];
    return { denied: denied.error?.message, conflictAccepted: conflict.data?.accepted, lateSaveError: lateSave.error?.message, submitted: !!submitted.data?.submitted_at, savedAnswer: finalAttempt.answers[qid] };
  });
  expect(state.denied).toBe('not_authorized');
  expect(state.conflictAccepted).toBe(false);
  expect(state.lateSaveError).toBe('attempt_deadline_passed');
  expect(state.submitted).toBe(true);
  expect(state.savedAnswer).toBe(0);
});

test('the learner retries only missed questions on a phone without changing the recorded score', async ({ context }) => {
  const admin = await context.newPage();
  const learner = await context.newPage();
  await prepare(admin);
  await prepare(learner);
  await createPublishedAssessment(admin);
  await signInStudent(learner);
  await learner.setViewportSize({ width: 375, height: 740 });
  await learner.locator('#student-space-content [data-sp-action="assessment"]').click();
  const exam = learner.locator('#sp-dialog');
  // One correct, one wrong, one unanswered.
  await exam.locator('input[name="sp-answer"][value="0"]').check();
  await exam.locator('[data-exam-next]').click();
  await exam.locator('input[name="sp-answer"][value="1"]').check();
  await exam.locator('[data-exam-next]').click();
  learner.once('dialog', dialog => dialog.accept());
  await exam.locator('[data-exam-finish]').click();
  await expect(exam).toContainText('1 / 3');

  await exam.locator('[data-result-retry]').click();
  await expect(exam.locator('.sp-question')).toHaveCount(2);
  await expect(exam).not.toContainText('Quel organite');
  await expect(exam).not.toContainText('L’ADN porte');
  await exam.locator('[data-review-check]').click();
  await expect(exam.locator('[data-review-status]')).toContainText('أجب عن جميع الأسئلة');
  await exam.locator('input[name="sp-review-0"][value="0"]').check();
  await exam.locator('input[name="sp-review-1"][value="1"]').check();
  await exam.locator('[data-review-check]').click();
  await expect(exam).toContainText('إجاباتك الصحيحة: 1 / 2');
  await exam.locator('[data-review-again]').click();
  await expect(exam.locator('.sp-question')).toHaveCount(1);
  await exam.locator('input[name="sp-review-0"][value="0"]').check();
  await exam.locator('[data-review-check]').click();
  await expect(exam).toContainText('إجاباتك الصحيحة: 1 / 1');
  await expect(exam.locator('[data-review-again]')).toHaveCount(0);
  await learner.screenshot({ path: '/tmp/retry.png' });

  const state = await learner.evaluate(() => window.__learningFixture.snapshot());
  expect(state.attempts).toHaveLength(1);
  expect(state.attempts[0].score).toBe(1);
});
