const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const Insights = require('../student-platform-insights.js');

function attempts() {
  return [
    {
      id: 'a1', quizId: 'quiz-1', title: 'تدريب الوراثة', date: 100,
      feedback: [
        { id: 'q1', prompt: 'سؤال أول', options: ['A', 'B'], answer: 1, selected: 0, correct: false },
        { id: 'q2', prompt: 'سؤال ثانٍ', options: ['C', 'D'], answer: 0, selected: 0, correct: true },
        { id: 'q3', prompt: 'سؤال ثالث', options: ['E', 'F'], answer: 1, selected: null, correct: false }
      ]
    },
    {
      id: 'a2', quizId: 'quiz-1', title: 'تدريب الوراثة المحدّث', date: 200,
      feedback: [
        { id: 'q1', prompt: 'سؤال أول', options: ['A', 'B'], answer: 1, selected: 1, correct: true },
        { id: 'q2', prompt: 'سؤال ثانٍ', options: ['C', 'D'], answer: 0, selected: 0, correct: true },
        { id: 'q3', prompt: 'سؤال ثالث', options: ['E', 'F'], answer: 1, selected: 1, correct: true },
        { id: 'q4', prompt: 'سؤال رابع', options: ['G', 'H'], answer: 1, selected: 1, correct: true }
      ]
    }
  ];
}

test('analyze aggregates saved practice feedback per question and classifies evidence states', () => {
  const analysis = Insights.analyze(attempts());
  assert.equal(analysis.summary.attempts, 2);
  assert.equal(analysis.summary.quizzes, 1);
  assert.equal(analysis.summary.questions, 4);
  assert.equal(analysis.summary.review, 2);
  assert.equal(analysis.summary.practicing, 1);
  assert.equal(analysis.summary.secure, 1);
  const quiz = analysis.quizzes[0];
  assert.equal(quiz.title, 'تدريب الوراثة المحدّث');
  assert.equal(quiz.attempts, 2);
  assert.deepEqual(quiz.counts, { review: 2, practicing: 1, secure: 1 });
  const [first, second, third] = quiz.questions;
  assert.equal(first.prompt, 'سؤال أول');
  assert.equal(first.state, 'review');
  assert.equal(first.accuracy, 50);
  assert.equal(first.lastWrong, 'A');
  assert.equal(first.correctAnswer, 'B');
  assert.equal(second.state, 'review');
  assert.equal(second.unanswered, 1);
  assert.equal(second.lastWrong, 'لم تتم الإجابة');
  assert.equal(second.correctAnswer, 'F');
  assert.equal(third.state, 'practicing');
  assert.equal(third.accuracy, 100);
  assert.equal(quiz.questions[3].state, 'secure');
  assert.equal(quiz.questions[3].accuracy, 100);
});

test('stateOf applies thresholds and analyze ignores malformed attempts without throwing', () => {
  assert.equal(Insights.stateOf({ attempts: 1, accuracy: 0 }), 'review');
  assert.equal(Insights.stateOf({ attempts: 2, accuracy: 70 }), 'practicing');
  assert.equal(Insights.stateOf({ attempts: 2, accuracy: 80 }), 'secure');
  assert.equal(Insights.stateOf({ attempts: 1, accuracy: 100 }), 'practicing');
  const empty = Insights.analyze(null);
  assert.deepEqual(empty.questions, []);
  assert.equal(Insights.render(empty), '');
  const malformed = Insights.analyze([
    null,
    { quizId: '', feedback: [{ prompt: 'x', correct: true }] },
    { quizId: 'quiz-2', feedback: [null, { prompt: '' }, { prompt: 'صالح', options: ['أ'], answer: 5, selected: 'bad', correct: false }] }
  ]);
  assert.equal(malformed.summary.attempts, 1);
  assert.equal(malformed.questions.length, 1);
  assert.equal(malformed.questions[0].state, 'review');
  assert.equal(malformed.questions[0].lastWrong, 'لم تتم الإجابة');
  assert.equal(malformed.questions[0].correctAnswer, '');
});

test('render escapes content, exposes review actions and respects the display limit', () => {
  const data = attempts();
  data[0].title = '<img src=x onerror=alert(1)>';
  data[1].title = '<img src=x onerror=alert(1)>';
  data[0].feedback[0].prompt = '<b>سؤال</b> & "اختبار"';
  data[1].feedback[0].prompt = '<b>سؤال</b> & "اختبار"';
  data[0].feedback[0].options[1] = '<script>الإجابة</script>';
  const analysis = Insights.analyze(data);
  const html = Insights.render(analysis);
  assert.match(html, /data-insights-panel/);
  assert.doesNotMatch(html, /<img src=x/);
  assert.doesNotMatch(html, /<script>الإجابة/);
  assert.match(html, /&lt;b&gt;سؤال&lt;\/b&gt; &amp; &quot;اختبار&quot;/);
  assert.match(html, /data-sp-action="review-practice" data-id="quiz-1"/);
  assert.match(html, /data-sp-action="practice" data-id="quiz-1"/);
  assert.equal((html.match(/data-sp-action="review-practice"/g) || []).length, 2);
  assert.equal((html.match(/data-sp-action="practice"/g) || []).length, 2);
  assert.match(html, /data-insight-question data-insight-state="review"/);
  assert.match(html, /آخر اختيار خاطئ/);
  assert.match(html, /الإجابة الصحيحة/);
  assert.match(html, /أعد تدريب هذا الاختبار/);
  const limited = Insights.render(analysis, { limit: 2 });
  assert.equal((limited.match(/data-insight-question/g) || []).length, 2);
  assert.match(limited, /عُرضت 2 من 4 أسئلة/);
  const secureOnly = Insights.analyze([{ quizId: 'q', title: 'تدريب', date: 1, feedback: [{ id: 's', prompt: 'س', options: ['أ', 'ب'], answer: 0, selected: 0, correct: true }] }]);
  assert.match(Insights.render(secureOnly), /لا أسئلة معلّقة/);
});

test('index loads the insights module after mastery and before exams and platform bootstrap', () => {
  const root = path.join(__dirname, '..');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'student-platform.css'), 'utf8');
  const mastery = html.indexOf('student-platform-mastery.js?v=20261230-mastery-actions-v1');
  const insights = html.indexOf('student-platform-insights.js?v=20261230-focused-review-v1');
  const exams = html.indexOf('student-platform-exams.js?v=20261230-focused-review-v1');
  const platform = html.indexOf('student-platform.js?v=20261230-mastery-actions-v1');
  assert.ok(mastery > 0 && insights > mastery && exams > insights && platform > exams);
  assert.match(html, /student-platform\.css\?v=20261230-insights-v1/);
  assert.match(css, /\.sp-insights-panel\{/);
  assert.match(css, /\.sp-insight-card\[data-insight-state="review"\]/);
  assert.match(css, /@media\(max-width:720px\)\{[\s\S]*\.sp-insight-head\{flex-direction:column\}/);
});
