/* Per-question review insights computed from saved local practice attempts. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GoSVTPlatformInsights = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const STATE_LABELS = Object.freeze({ review: 'تحتاج مراجعة', practicing: 'قيد التثبيت', secure: 'فهم مستقر' });
  const STATE_ORDER = Object.freeze({ review: 0, practicing: 1, secure: 2 });
  const LIMIT = 6;
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function finite(value) {
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }

  function stateOf(question) {
    const attempts = question.attempts;
    const accuracy = question.accuracy;
    if (!attempts) return 'practicing';
    if (accuracy < 70) return 'review';
    if (attempts >= 2 && accuracy >= 80) return 'secure';
    return 'practicing';
  }

  function questionKey(question) {
    const id = String(question.id || '').trim().slice(0, 80);
    const prompt = String(question.prompt || '').trim();
    return id ? id + '|' + prompt : prompt;
  }

  function analyze(attempts) {
    const quizzes = new Map();
    const list = (Array.isArray(attempts) ? attempts : [])
      .filter(item => item && typeof item === 'object' && !Array.isArray(item) && Array.isArray(item.feedback))
      .slice()
      .sort((a, b) => (finite(a.date) || 0) - (finite(b.date) || 0));
    for (const attempt of list) {
      const quizId = String(attempt.quizId || '').trim().slice(0, 200);
      if (!quizId) continue;
      const title = String(attempt.title || '').trim().slice(0, 300) || 'تدريب محفوظ';
      const date = finite(attempt.date) || 0;
      let quiz = quizzes.get(quizId);
      if (!quiz) {
        quiz = { id: quizId, title, attempts: 0, questions: new Map() };
        quizzes.set(quizId, quiz);
      }
      quiz.title = title;
      quiz.attempts++;
      for (const raw of attempt.feedback) {
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
        const prompt = String(raw.prompt || '').trim().slice(0, 2000);
        if (!prompt) continue;
        const key = questionKey({ id: raw.id, prompt });
        let question = quiz.questions.get(key);
        if (!question) {
          question = { key, prompt, attempts: 0, correct: 0, wrong: 0, unanswered: 0, lastWrong: '', correctAnswer: '', lastDate: 0 };
          quiz.questions.set(key, question);
        }
        const options = Array.isArray(raw.options) ? raw.options.map(option => String(option == null ? '' : option).slice(0, 500)) : [];
        const answerIndex = Number.isInteger(raw.answer) && raw.answer >= 0 && raw.answer < options.length ? raw.answer : null;
        const correct = raw.correct === true;
        question.attempts++;
        if (correct) question.correct++;
        else {
          question.wrong++;
          if (!Number.isInteger(raw.selected) || raw.selected < 0 || raw.selected >= options.length) question.unanswered++;
          const selected = Number.isInteger(raw.selected) && raw.selected >= 0 && raw.selected < options.length ? options[raw.selected] : '';
          question.lastWrong = selected || 'لم تتم الإجابة';
          if (answerIndex !== null) question.correctAnswer = options[answerIndex];
        }
        question.lastDate = date;
      }
    }
    const result = [];
    for (const quiz of quizzes.values()) {
      const questions = [...quiz.questions.values()].map(question => {
        const accuracy = question.attempts ? Math.round(question.correct / question.attempts * 100) : 0;
        const item = Object.assign({}, question, {
          quizId: quiz.id,
          quizTitle: quiz.title,
          accuracy,
          state: stateOf({ attempts: question.attempts, accuracy })
        });
        item.stateLabel = STATE_LABELS[item.state];
        return item;
      }).filter(question => question.attempts > 0)
        .sort((a, b) => STATE_ORDER[a.state] - STATE_ORDER[b.state] || a.accuracy - b.accuracy || b.wrong - a.wrong || b.lastDate - a.lastDate);
      if (!questions.length) continue;
      result.push({
        id: quiz.id,
        title: quiz.title,
        attempts: quiz.attempts,
        questions,
        counts: {
          review: questions.filter(question => question.state === 'review').length,
          practicing: questions.filter(question => question.state === 'practicing').length,
          secure: questions.filter(question => question.state === 'secure').length
        }
      });
    }
    result.sort((a, b) => b.counts.review - a.counts.review || b.attempts - a.attempts || a.title.localeCompare(b.title, 'ar'));
    const questions = result.flatMap(quiz => quiz.questions);
    return {
      quizzes: result,
      questions,
      summary: {
        attempts: result.reduce((sum, quiz) => sum + quiz.attempts, 0),
        quizzes: result.length,
        questions: questions.length,
        review: questions.filter(question => question.state === 'review').length,
        practicing: questions.filter(question => question.state === 'practicing').length,
        secure: questions.filter(question => question.state === 'secure').length
      }
    };
  }

  function render(analysis, options) {
    const summary = analysis && analysis.summary;
    const questions = analysis && Array.isArray(analysis.questions) ? analysis.questions : [];
    if (!summary || !questions.length) return '';
    const limit = Math.max(1, Math.min(20, Math.round(finite(options && options.limit) || LIMIT)));
    const shown = questions.slice(0, limit);
    const chips = '<div class="sp-insights-summary">' +
      '<span class="sp-insight-chip">' + esc(summary.questions) + ' سؤالًا محللًا</span>' +
      '<span class="sp-insight-chip is-review">' + esc(summary.review) + ' تحتاج مراجعة</span>' +
      '<span class="sp-insight-chip">' + esc(summary.practicing) + ' قيد التثبيت</span>' +
      '<span class="sp-insight-chip is-secure">' + esc(summary.secure) + ' فهم مستقر</span>' +
      '</div>';
    const cards = shown.map(question => {
      const evidence = 'أصبت في ' + esc(question.correct) + ' من ' + esc(question.attempts) + ' محاولة · الدقة ' + esc(question.accuracy) + '%' +
        (question.unanswered ? ' · دون إجابة: ' + esc(question.unanswered) : '');
      const answers = (question.lastWrong || question.correctAnswer)
        ? '<div class="sp-insight-answers" dir="auto">' +
          (question.lastWrong ? '<p><span>آخر اختيار خاطئ:</span> ' + esc(question.lastWrong) + '</p>' : '') +
          (question.correctAnswer ? '<p><span>الإجابة الصحيحة:</span> ' + esc(question.correctAnswer) + '</p>' : '') +
          '</div>'
        : '';
      const action = question.state === 'review'
        ? '<button type="button" class="sp-text-link" data-sp-action="review-practice" data-id="' + esc(question.quizId) + '">تدرّب على أسئلة المراجعة</button>'
        : '<button type="button" class="sp-text-link" data-sp-action="practice" data-id="' + esc(question.quizId) + '">أعد تدريب هذا الاختبار</button>';
      return '<article class="sp-insight-card" data-insight-question data-insight-state="' + esc(question.state) + '" data-insight-quiz="' + esc(question.quizId) + '">' +
        '<div class="sp-insight-head"><div><small class="sp-insight-quiz">' + esc(question.quizTitle) + '</small><h4 dir="auto">' + esc(question.prompt) + '</h4></div>' +
        '<span class="sp-insight-badge is-' + esc(question.state) + '">' + esc(question.stateLabel) + '</span></div>' +
        '<p class="sp-insight-evidence">' + evidence + '</p>' +
        answers +
        '<div class="sp-insight-actions">' + action + '</div>' +
        '</article>';
    }).join('');
    return '<section class="sp-panel sp-insights-panel" data-insights-panel>' +
      '<div class="sp-section-heading"><div><h2>قراءة أسئلتك بعد التدريب</h2><p>تحليل محلي من محاولات التدريب المحفوظة على هذا الجهاز، بمقارنة إجاباتك بالإجابة الصحيحة. مؤشر تعليمي للمراجعة وليس نقطة امتحان رسمية.</p></div>' +
      '<span class="sp-mini-pill">' + (summary.review ? esc(summary.review) + ' بحاجة إلى مراجعة' : 'لا أسئلة معلّقة') + '</span></div>' +
      chips +
      '<div class="sp-insights-list">' + cards + '</div>' +
      (questions.length > shown.length ? '<p class="sp-insights-more">عُرضت ' + esc(shown.length) + ' من ' + esc(questions.length) + ' أسئلة؛ الأسئلة الأكثر حاجة إلى مراجعة تظهر أولًا.</p>' : '') +
      '</section>';
  }

  return Object.freeze({ analyze, render, stateOf, STATE_LABELS, LIMIT });
});
