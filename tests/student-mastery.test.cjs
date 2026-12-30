'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const M = require('../student-platform-mastery.js');
const root = path.join(__dirname, '..');

test('mastery status follows lesson, linked quiz and lab evidence', () => {
  assert.deepEqual(
    { state: M.status({ completed: false }).state, nextKey: M.status({ completed: false }).nextKey, label: M.status({ completed: false }).label },
    { state: 'not-started', nextKey: 'start-lesson', label: 'لم يبدأ' }
  );
  assert.equal(M.status({ completed: true, hasQuiz: false }).state, 'mastered');
  assert.equal(M.status({ completed: true, hasQuiz: true }).state, 'in-progress');
  assert.equal(M.status({ completed: true, hasQuiz: true }).nextKey, 'take-quiz');
  assert.equal(M.status({ completed: true, hasQuiz: true, quizAttempts: 1, quizBest: 85, quizLast: 85 }).state, 'mastered');
  assert.equal(M.status({ completed: true, hasQuiz: true, quizAttempts: 1, quizBest: 85, quizLast: 85, labsTotal: 2, labsCompleted: 1 }).nextKey, 'try-lab');
  assert.equal(M.status({ completed: true, hasQuiz: true, quizAttempts: 2, quizBest: 85, quizLast: 50 }).nextKey, 'review-quiz');
  assert.equal(M.status({ completed: true, hasQuiz: true, quizAttempts: 1, quizBest: 75, quizLast: 75 }).nextKey, 'retry-quiz');
  const labOnly = M.status({ completed: false, labsTotal: 1, labsCompleted: 1 });
  assert.equal(labOnly.state, 'in-progress');
  assert.equal(labOnly.nextKey, 'finish-lesson');
  assert.equal(M.status({ completed: false, quizAttempts: 1, quizBest: 60, quizLast: 60 }).nextKey, 'finish-lesson');
  assert.equal(M.status({ completed: true, hasQuiz: true, quizAttempts: 1, quizBest: 90, quizLast: 90 }).nextKey, 'review-mastered');
});

test('mastery summary and rendered map expose evidence and actions safely', () => {
  const items = [
    { id: 'course-a', title: 'درس <script>alert(1)</script>', completed: true, hasQuiz: true, quizId: 'quiz-a', quizAttempts: 2, quizBest: 85, quizLast: 85, labsTotal: 2, labsCompleted: 2 },
    { id: 'course-b', title: 'درس ثانٍ', completed: false, hasQuiz: true, quizId: 'quiz-b', quizAttempts: 0, labsTotal: 0, labsCompleted: 0 },
    { id: 'course-c', title: 'درس ثالث', completed: true, hasQuiz: true, quizId: 'quiz-c', quizAttempts: 2, quizBest: 85, quizLast: 50, labsTotal: 0, labsCompleted: 0 }
  ];
  const summary = M.summarize(items);
  assert.equal(summary.total, 3);
  assert.equal(summary.started, 2);
  assert.equal(summary.mastered, 1);
  assert.equal(summary.items[1].status.nextKey, 'start-lesson');
  assert.equal(summary.items[2].status.nextKey, 'review-quiz');

  const html = M.render(items);
  assert.match(html, /data-mastery-panel/);
  assert.match(html, /1 \/ 3 متقن/);
  assert.match(html, /data-mastery-course="course-a" data-mastery-state="mastered"/);
  assert.match(html, /data-mastery-course="course-b" data-mastery-state="not-started"/);
  assert.match(html, /data-mastery-course="course-c" data-mastery-state="in-progress"/);
  assert.match(html, /الدرس: مكتمل/);
  assert.match(html, /التدريب: أفضل 85% · آخر 85%/);
  assert.match(html, /المختبر: 2 من 2 وحدة مكتملة/);
  assert.match(html, /الخطوة التالية: راجع تفسير الأخطاء ثم أعد التدريب/);
  assert.match(html, /data-sp-action="open" data-id="course-b"/);
  assert.match(html, /data-sp-action="practice" data-id="quiz-a"/);
  assert.doesNotMatch(html, /<script>alert/);
  assert.equal(M.render([]), '');
});

test('mastery map offers a direct action for the next incomplete lab unit', () => {
  const guided = M.render([{
    id: 'guided-course', title: 'درس إنزيمات', completed: true, hasQuiz: true, quizId: 'q', quizAttempts: 2, quizBest: 90, quizLast: 90,
    labsTotal: 1, labsCompleted: 0,
    labUnits: [{ key: 'guided:enzyme', label: 'مختبر الإنزيمات', kind: 'guided', actionId: 'enzyme', done: false }]
  }]);
  assert.match(guided, /الخطوة التالية: جرّب الوحدة المرتبطة في المختبر/);
  assert.match(guided, /data-sp-action="lab" data-id="enzyme" data-mastery-lab="guided:enzyme"/);

  const pageLab = M.render([{
    id: 'page-course', title: 'درس نبات', completed: true, hasQuiz: false, labsTotal: 2, labsCompleted: 1,
    labUnits: [
      { key: 'molecular:plant', label: 'الخلية النباتية', kind: 'page', page: '/student-molecular-lab.html?model=plant', done: true },
      { key: 'guided:photosynthesis', label: 'ورقة خضراء', kind: 'guided', actionId: 'photosynthesis', done: false }
    ]
  }]);
  assert.match(pageLab, /data-sp-action="lab" data-id="photosynthesis" data-mastery-lab="guided:photosynthesis"/);
  assert.doesNotMatch(pageLab, /data-mastery-lab="molecular:plant"/);

  const pageOnly = M.render([{
    id: 'page-only', title: 'درس خلية', completed: false, hasQuiz: false, labsTotal: 1, labsCompleted: 0,
    labUnits: [{ key: 'molecular:animal', label: 'الخلية الحيوانية', kind: 'page', page: '/student-molecular-lab.html?model=animal', done: false }]
  }]);
  assert.match(pageOnly, /href="\/student-molecular-lab.html\?model=animal" target="_blank" rel="noopener" data-mastery-lab="molecular:animal"/);

  const station = M.render([{
    id: 'station-course', title: 'درس محطة', completed: true, hasQuiz: false, labsTotal: 1, labsCompleted: 0,
    labUnits: [{ key: 'laboratory:enzyme-lab', label: 'مختبر <الإنزيمات>', kind: 'station', stationId: 'enzyme-lab', done: false }]
  }]);
  assert.match(station, /href="\/laboratory.html#enzyme-lab" target="_blank" rel="noopener" data-mastery-lab="laboratory:enzyme-lab"/);
  assert.match(station, /مختبر &lt;الإنزيمات&gt;/);
  assert.doesNotMatch(station, /<الإنزيمات>/);

  const done = M.render([{
    id: 'done-course', title: 'درس مكتمل', completed: true, hasQuiz: false, labsTotal: 1, labsCompleted: 1,
    labUnits: [{ key: 'guided:enzyme', label: 'مختبر الإنزيمات', kind: 'guided', actionId: 'enzyme', done: true }]
  }]);
  assert.doesNotMatch(done, /data-mastery-lab/);
});

test('student platform loads the mastery map before its progress view and exposes responsive styles', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const mastery = html.indexOf('student-platform-mastery.js?v=20261230-mastery-actions-v1');
  const platform = html.indexOf('student-platform.js?v=20261230-mastery-actions-v1');
  assert.ok(mastery > 0 && platform > mastery, 'mastery module loads before platform controller');
  assert.match(html, /student-platform\.css\?v=20261230-insights-v1/);
  const script = fs.readFileSync(path.join(root, 'student-platform.js'), 'utf8');
  assert.match(script, /function masteryPanel\(\)/);
  assert.match(script, /masteryPanel\(\)/);
  const css = fs.readFileSync(path.join(root, 'student-platform.css'), 'utf8');
  for (const selector of ['.sp-mastery-panel', '.sp-mastery-list', '.sp-mastery-item', '.sp-mastery-evidence', '.sp-mastery-actions']) {
    assert.ok(css.includes(selector), 'styles include ' + selector);
  }
  assert.match(css, /@media\(max-width:720px\)\{\.sp-mastery-list\{grid-template-columns:1fr\}\}/);
});
