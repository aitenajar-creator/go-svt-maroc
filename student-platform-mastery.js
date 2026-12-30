/* Evidence-based mastery map that connects lessons, linked practice and digital labs. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GoSVTPlatformMastery = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const STATE_LABELS = Object.freeze({ mastered: 'متقن', 'in-progress': 'قيد التثبيت', 'not-started': 'لم يبدأ' });
  const NEXT_LABELS = Object.freeze({
    'start-lesson': 'ابدأ بقراءة الدرس.',
    'finish-lesson': 'أكمل قراءة الدرس ثم اختبر فهمك.',
    'take-quiz': 'اختبر فهمك بتدريب قصير مرتبط بالدرس.',
    'review-quiz': 'راجع تفسير الأخطاء ثم أعد التدريب.',
    'retry-quiz': 'أعد التدريب لرفع أفضل نتيجة إلى 80% على الأقل.',
    'try-lab': 'جرّب الوحدة المرتبطة في المختبر لتثبيت الفهم.',
    'review-mastered': 'حافظ على إتقانك بمراجعة قصيرة أو تدريب سريع.'
  });
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function finite(value) {
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }

  function status(item) {
    const value = item && typeof item === 'object' ? item : {};
    const completed = value.completed === true;
    const hasQuiz = value.hasQuiz === true;
    const attempts = Math.max(0, Math.round(finite(value.quizAttempts) || 0));
    const best = attempts ? finite(value.quizBest) : null;
    const last = attempts ? finite(value.quizLast) : null;
    const labsTotal = Math.max(0, Math.round(finite(value.labsTotal) || 0));
    const labsCompleted = Math.min(labsTotal, Math.max(0, Math.round(finite(value.labsCompleted) || 0)));
    let state = 'not-started';
    if (completed || attempts > 0 || labsCompleted > 0) state = 'in-progress';
    if (completed && (!hasQuiz || (attempts > 0 && best !== null && best >= 80 && (last === null || last >= 70)))) state = 'mastered';
    let nextKey;
    if (state === 'mastered') nextKey = labsTotal > labsCompleted ? 'try-lab' : 'review-mastered';
    else if (state === 'not-started') nextKey = 'start-lesson';
    else if (!completed) nextKey = 'finish-lesson';
    else if (hasQuiz && attempts === 0) nextKey = 'take-quiz';
    else if (hasQuiz && last !== null && last < 70) nextKey = 'review-quiz';
    else if (hasQuiz) nextKey = 'retry-quiz';
    else nextKey = 'review-mastered';
    return {
      state,
      label: STATE_LABELS[state],
      completed,
      hasQuiz,
      attempts,
      best,
      last,
      labsTotal,
      labsCompleted,
      nextKey,
      next: NEXT_LABELS[nextKey]
    };
  }

  function summarize(items) {
    const list = (Array.isArray(items) ? items : []).map(item => Object.assign({}, item, { status: status(item) }));
    return {
      items: list,
      total: list.length,
      mastered: list.filter(item => item.status.state === 'mastered').length,
      started: list.filter(item => item.status.state !== 'not-started').length
    };
  }

  function labAction(unit) {
    const key = esc(unit.key || '');
    const label = esc(unit.label || unit.title || 'وحدة المختبر');
    if (!key) return '';
    if (unit.kind === 'guided' && unit.actionId) return '<button type="button" class="sp-text-link" data-sp-action="lab" data-id="' + esc(unit.actionId) + '" data-mastery-lab="' + key + '">جرّب في المختبر: ' + label + '</button>';
    if (unit.kind === 'page' && unit.page) return '<a class="sp-text-link" href="' + esc(unit.page) + '" target="_blank" rel="noopener" data-mastery-lab="' + key + '">افتح المختبر: ' + label + '</a>';
    if (unit.stationId) return '<a class="sp-text-link" href="/laboratory.html#' + encodeURIComponent(unit.stationId) + '" target="_blank" rel="noopener" data-mastery-lab="' + key + '">افتح المحطة: ' + label + '</a>';
    return '';
  }

  function render(items) {
    const summary = summarize(items);
    if (!summary.items.length) return '';
    return '<section class="sp-panel sp-mastery-panel" data-mastery-panel>' +
      '<div class="sp-section-heading"><div><h2>خريطة إتقان مسارك</h2><p>تجمع دليل تعلّمك من إكمال الدرس وأفضل نتيجة تدريب مرتبط وإنجاز وحدات المختبر. مؤشرات للتعلّم الذاتي وليست نقطًا رسمية.</p></div><span class="sp-mini-pill">' + summary.mastered + ' / ' + summary.total + ' متقن</span></div>' +
      '<div class="sp-mastery-list">' + summary.items.map(item => {
        const info = item.status;
        const id = esc(item.id || '');
        const evidence = '<li class="' + (info.completed ? 'is-done' : '') + '">الدرس: ' + (info.completed ? 'مكتمل' : 'لم يكتمل') + '</li>' +
          (info.hasQuiz
            ? '<li class="' + (info.attempts ? 'is-done' : '') + '">التدريب: ' + (info.attempts ? 'أفضل ' + esc(info.best) + '%' + (info.last !== null ? ' · آخر ' + esc(info.last) + '%' : '') : 'لم يبدأ') + '</li>'
            : '') +
          (info.labsTotal
            ? '<li class="' + (info.labsCompleted >= info.labsTotal ? 'is-done' : '') + '">المختبر: ' + (info.labsCompleted ? esc(info.labsCompleted) + ' من ' + esc(info.labsTotal) + ' وحدة مكتملة' : 'لم يبدأ') + '</li>'
            : '');
        const labUnits = Array.isArray(item.labUnits) ? item.labUnits : [];
        const pendingUnit = info.labsTotal > info.labsCompleted ? labUnits.find(unit => unit && unit.done !== true) : null;
        const actions = '<div class="sp-mastery-actions"><button type="button" class="sp-text-link" data-sp-action="open" data-id="' + id + '">فتح الدرس</button>' +
          (info.hasQuiz && item.quizId ? '<button type="button" class="sp-text-link" data-sp-action="practice" data-id="' + esc(item.quizId) + '">' + (info.attempts ? 'أعد التدريب' : 'اختبر فهمك') + '</button>' : '') +
          (pendingUnit ? labAction(pendingUnit) : '') +
          '</div>';
        return '<article class="sp-mastery-item" data-mastery-course="' + id + '" data-mastery-state="' + info.state + '">' +
          '<div class="sp-mastery-head"><h3 dir="auto">' + esc(item.title) + '</h3><span class="sp-mastery-badge">' + esc(info.label) + '</span></div>' +
          '<ul class="sp-mastery-evidence">' + evidence + '</ul>' +
          '<p class="sp-mastery-next">الخطوة التالية: ' + esc(info.next) + '</p>' +
          actions + '</article>';
      }).join('') + '</div></section>';
  }

  return Object.freeze({ status, summarize, render, STATE_LABELS, NEXT_LABELS });
});
