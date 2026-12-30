/* Unified progress view for the standalone physiology and molecular labs inside the student space. */
(function () {
  'use strict';
  const LABS = Object.freeze([
    Object.freeze({
      id: 'physiology',
      title: 'مختبر وظائف الأعضاء',
      shortTitle: 'مختبر الوظائف',
      description: 'رحلة تفاعلية في الجهاز الهضمي والتنفسي مع اختبار قصير بعد كل مسار.',
      page: '/student-physiology-lab.html',
      color: 'rose',
      items: Object.freeze([
        Object.freeze({ key: 'physiology:digestive', label: 'الجهاز الهضمي', total: 5, unit: 'مراحل' }),
        Object.freeze({ key: 'physiology:respiratory', label: 'الجهاز التنفسي', total: 4, unit: 'مراحل' })
      ])
    }),
    Object.freeze({
      id: 'molecular',
      title: 'مختبر الخلية والوراثة',
      shortTitle: 'مختبر الخلية والوراثة',
      description: 'استكشف مكوّنات الخلايا وجزيء DNA في نماذج ثلاثية الأبعاد مع بديل تفاعلي.',
      page: '/student-molecular-lab.html',
      color: 'lilac',
      items: Object.freeze([
        Object.freeze({ key: 'molecular:plant', label: 'الخلية النباتية', total: 6, unit: 'عناصر' }),
        Object.freeze({ key: 'molecular:animal', label: 'الخلية الحيوانية', total: 5, unit: 'عناصر' }),
        Object.freeze({ key: 'molecular:dna', label: 'جزيء DNA', total: 3, unit: 'أجزاء' })
      ])
    })
  ]);
  const ITEMS = {};
  LABS.forEach(lab => lab.items.forEach(item => { ITEMS[item.key] = { lab, item }; }));

  function integer(value, min, max, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n)));
  }
  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  }
  function blankSummary() {
    const summary = {};
    LABS.forEach(lab => lab.items.forEach(item => {
      summary[item.key] = { completed: false, bestScore: null, bestTotal: null };
    }));
    return summary;
  }
  function summarize(events) {
    const summary = blankSummary();
    if (!Array.isArray(events)) return summary;
    events.forEach(event => {
      if (!event || event.event_kind !== 'lab' || typeof event.resource_key !== 'string') return;
      const found = ITEMS[event.resource_key];
      if (!found) return;
      const { item } = found;
      const payload = event.payload;
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return;
      const status = summary[item.key];
      if (item.key.startsWith('physiology:')) {
        if (payload.source !== 'physiology-lab') return;
        if (payload.kind === 'journey-complete') {
          if (integer(payload.stagesVisited, 0, item.total, 0) >= item.total) status.completed = true;
        } else if (payload.kind === 'quiz-complete') {
          const total = integer(payload.total, 1, 20, 3);
          const score = integer(payload.score, 0, total, 0);
          if (status.bestScore === null || score / total >= status.bestScore / status.bestTotal) {
            status.bestScore = score;
            status.bestTotal = total;
          }
          if (integer(payload.stagesVisited, 0, item.total, 0) >= item.total) status.completed = true;
        }
      } else if (item.key.startsWith('molecular:')) {
        if (payload.source !== 'molecular-lab' || payload.kind !== 'model-complete') return;
        if (integer(payload.partsExplored, 0, item.total, 0) >= item.total) status.completed = true;
      }
    });
    return summary;
  }
  function statusLabel(status) {
    if (status.completed && status.bestScore !== null) return 'مكتمل · أفضل نتيجة ' + status.bestScore + '/' + status.bestTotal;
    if (status.completed) return 'مكتمل';
    if (status.bestScore !== null) return 'أفضل نتيجة ' + status.bestScore + '/' + status.bestTotal;
    return 'لم يُسجَّل بعد';
  }
  function renderOverview(events) {
    const summary = summarize(events);
    const total = LABS.reduce((sum, lab) => sum + lab.items.length, 0);
    const completed = LABS.reduce((sum, lab) => sum + lab.items.filter(item => summary[item.key].completed).length, 0);
    return '<section class="sp-panel sp-digital-labs" data-digital-labs>' +
      '<div class="sp-section-heading"><div><h2>المختبرات العلمية الرقمية</h2><p>الهضم والتنفس والخلايا والوراثة ضمن نفس مسار تعلّمك.</p></div><span class="sp-mini-pill">' + completed + ' / ' + total + ' وحدات مكتملة</span></div>' +
      '<div class="sp-digital-lab-grid">' +
      LABS.map(lab => '<article class="sp-digital-lab" data-digital-lab="' + lab.id + '">' +
        '<div class="sp-digital-lab-head"><span class="sp-digital-lab-mark ' + lab.color + '" aria-hidden="true">' + (lab.id === 'physiology' ? 'و' : 'خ') + '</span><div><h3>' + escapeHtml(lab.title) + '</h3><p>' + escapeHtml(lab.description) + '</p></div></div>' +
        '<ul class="sp-digital-lab-items">' + lab.items.map(item => {
          const status = summary[item.key];
          return '<li class="sp-digital-lab-item' + (status.completed ? ' is-done' : '') + '" data-lab-unit="' + item.key + '"><span><b>' + escapeHtml(item.label) + '</b><small>' + item.total + ' ' + escapeHtml(item.unit) + '</small></span><strong>' + escapeHtml(statusLabel(status)) + '</strong></li>';
        }).join('') + '</ul>' +
        '<div class="sp-dialog-actions"><a class="sp-button primary" href="' + escapeHtml(lab.page) + '" target="_blank" rel="noopener" data-lab-open="' + lab.id + '">افتح المختبر</a></div>' +
        '</article>').join('') +
      '</div>' +
      '<p class="sp-lab-expanded-note">تظهر الإنجازات بعد اكتمال المسار أو النموذج أو الاختبار، وتُزامن مع حسابك عند توفره. المحاكاة تعليمية وليست قياسات مخبرية.</p>' +
      '</section>';
  }
  function renderProgress(events) {
    const summary = summarize(events);
    const done = [];
    LABS.forEach(lab => lab.items.forEach(item => {
      if (summary[item.key].completed) done.push({ lab, item, status: summary[item.key] });
    }));
    return '<section class="sp-panel sp-digital-progress-panel" data-digital-progress>' +
      '<div class="sp-section-heading"><div><h2>وحدات المختبرات الرقمية المنجزة</h2><p>الهضم والتنفس والخلايا والوراثة، بنفس مفهوم تأكيد الإنجاز المستعمل في محطات المختبر.</p></div><span class="sp-mini-pill">' + done.length + ' / 5</span></div>' +
      (done.length
        ? '<div class="sp-digital-progress-list">' + done.map(entry => '<a class="sp-digital-progress-item" href="' + escapeHtml(entry.lab.page) + '" target="_blank" rel="noopener" data-lab-progress-unit="' + entry.item.key + '"><span><b>' + escapeHtml(entry.item.label) + '</b><small>' + escapeHtml(entry.lab.title) + '</small></span><strong>' + escapeHtml(statusLabel(entry.status)) + '</strong></a>').join('') + '</div>'
        : '<div class="sp-suggestion"><strong>ابدأ بوحدة واحدة.</strong>أكمل مسارًا في مختبر وظائف الأعضاء أو نموذجًا في مختبر الخلية والوراثة ليظهر إنجازك هنا.</div>') +
      '<div class="sp-dialog-actions" style="margin-top:15px">' + LABS.map(lab => '<a class="sp-button" href="' + escapeHtml(lab.page) + '" target="_blank" rel="noopener">' + escapeHtml(lab.shortTitle) + '</a>').join('') + '</div>' +
      '</section>';
  }
  window.GoSVTPlatformLabOverview = Object.freeze({ labs: LABS, summarize, renderOverview, renderProgress });
})();
