/* GO SVT Maroc — Student performance analytics (account-scoped, read-only dashboard). */
(function () {
  'use strict';

  const ROOT_ID = 'gs-performance-analytics';
  const TEXT = {
    ar: {
      eyebrow: 'تحليل أدائك الدراسي', title: 'تقدمك بالأرقام',
      subtitle: 'تابع تطور نتائجك وحدد ما يستحق مراجعة إضافية.',
      attempts: 'عدد المحاولات', average: 'المعدل العام', recent: 'معدل آخر 5 محاولات', lastAttempt: 'آخر محاولة',
      byQuiz: 'الأداء حسب الاختبار', quizScope: 'يعرض هذا الملخص', quizScopeSuffix: 'من أصل', quizScopeOrder: 'اختباراً، مرتبة من الأقل إلى الأعلى.', quizAttempts: 'محاولة', quizAverage: 'المتوسط', quizBest: 'الأفضل', quizLatest: 'الأخيرة', quizProgress: 'التطور', quizNotEnough: 'محاولة واحدة؛ لا توجد مقارنة بعد', quizImproved: 'تحسن', quizDeclined: 'تراجع', quizStable: 'مستقر',
      linkedLesson: 'الدرس المرتبط', openLesson: 'فتح الدرس',
      best: 'أفضل نتيجة', chart: 'تطور نتائج الاختبارات', chartHint: 'يعرض الرسم آخر 8 محاولات بترتيبها الزمني.',
      noChart: 'أنجز اختباراً واحداً على الأقل ليظهر تطور نتائجك هنا.',
      trendUp: 'تحسن', trendDown: 'انخفاض', trendFlat: 'مستقر', noTrend: 'تحتاج إلى محاولات أكثر للمقارنة',
      points: 'نقطة مئوية مقارنة بالمحاولات الخمس السابقة',
      focus: 'مجالات تستحق المراجعة', focusHint: 'اقتراحات مبنية على نتائجك والأخطاء المسجلة.',
      review: 'راجع أخطاء هذا الاختبار', noWeak: 'لا توجد حالياً أخطاء متكررة تستدعي اقتراح مراجعة محددة. واصل التدريب!',
      quiz: 'اختبار', errors: 'أخطاء مسجلة', mean: 'متوسط النتائج', question: 'سؤال يحتاج إلى مراجعة',
      allGood: 'أداء جيد! حافظ على المراجعة المنتظمة.',
      goQuiz: 'استكشف الاختبارات', empty: 'ستظهر تحليلاتك بعد إنجاز أول اختبار.',
      date: 'المحاولة', details: 'عرض النتائج بالأرقام', attemptNumber: 'رقم المحاولة', score: 'النتيجة'
    },
    fr: {
      eyebrow: 'ANALYSE DE VOS RÉSULTATS', title: 'Votre progression en chiffres',
      subtitle: 'Suivez vos résultats et repérez les notions à retravailler.',
      attempts: 'Tentatives', average: 'Moyenne générale', recent: 'Moyenne des 5 dernières', lastAttempt: 'Dernière tentative',
      byQuiz: 'Résultats par quiz', quizScope: 'Cette synthèse affiche', quizScopeSuffix: 'sur', quizScopeOrder: 'quiz, classés de la moyenne la plus faible à la plus élevée.', quizAttempts: 'tentatives', quizAverage: 'Moyenne', quizBest: 'Meilleur', quizLatest: 'Dernier', quizProgress: 'Évolution', quizNotEnough: 'Une seule tentative ; comparaison indisponible', quizImproved: 'En progrès', quizDeclined: 'En baisse', quizStable: 'Stable',
      linkedLesson: 'Cours associé', openLesson: 'Ouvrir le cours',
      best: 'Meilleur score', chart: 'Évolution des résultats', chartHint: 'Les 8 dernières tentatives sont affichées dans l’ordre chronologique.',
      noChart: 'Effectuez au moins un quiz pour afficher votre évolution.',
      trendUp: 'En hausse', trendDown: 'En baisse', trendFlat: 'Stable', noTrend: 'Plus de tentatives sont nécessaires pour comparer',
      points: 'points par rapport aux cinq tentatives précédentes',
      focus: 'Points à retravailler', focusHint: 'Suggestions fondées sur vos résultats et erreurs enregistrées.',
      review: 'Revoir les erreurs de ce quiz', noWeak: 'Aucune difficulté particulière détectée pour le moment. Continuez à vous entraîner !',
      quiz: 'Quiz', errors: 'erreurs enregistrées', mean: 'Moyenne', question: 'Question à retravailler',
      allGood: 'Bon travail ! Gardez un rythme de révision régulier.',
      goQuiz: 'Découvrir les quiz', empty: 'Vos analyses apparaîtront après votre premier quiz.',
      date: 'Tentative', details: 'Afficher les résultats en chiffres', attemptNumber: 'N° de tentative', score: 'Résultat'
    }
  };

  function isFrench() { return document.documentElement.lang === 'fr'; }
  function isEnglish() { return document.documentElement.lang === 'en'; }
  function englishText(value) {
    if (typeof value !== 'string') return value;
    const translated = window.GOSVTLanguage && typeof window.GOSVTLanguage.t === 'function' ? window.GOSVTLanguage.t(value) : value;
    return translated || value;
  }
  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  }
  function getData() {
    if (!window.StudentSpace || !window.StudentAccount ||
        typeof window.StudentAccount.isLoggedIn !== 'function' ||
        !window.StudentAccount.isLoggedIn()) return null;
    const id = typeof window.StudentAccount.activeProfileId === 'function'
      ? window.StudentAccount.activeProfileId() : null;
    if (!id) return null;
    try { return window.StudentSpace.getProfileData(id); } catch (_) { return null; }
  }
  function validAttempts(data) {
    return (Array.isArray(data && data.quizResults) ? data.quizResults : [])
      .filter(a => {
        if (!a || typeof a !== 'object' || Array.isArray(a)) return false;
        const quizId = typeof a.quizId === 'string' ? a.quizId.trim() : '';
        const percentage = Number(a.percentage);
        const date = Number(a.date);
        return quizId.length > 0 && quizId.length <= 200 &&
          Number.isFinite(percentage) && percentage >= 0 && percentage <= 100 &&
          Number.isFinite(date) && date > 0;
      })
      .map(a => ({ ...a, percentage: Number(a.percentage), date: Number(a.date) }))
      .sort((a, b) => a.date - b.date);
  }
  // Metadata is loaded only for modern quiz IDs that are safe site-local paths.
  // Legacy hash IDs remain untouched and never receive guessed lesson links.
  const quizMetadata = new Map();
  function loadQuizMetadata(id) {
    const path = String(id || '').trim().replace(/^\/+/, '');
    if (!/^quiz\/(?:arabe|francais)\/(?:TC|1BAC|2BAC)\/[A-Za-z0-9_\-./\u0600-\u06FF ]+\.json$/i.test(path) ||
        path.split('/').includes('..')) return Promise.resolve(null);
    if (quizMetadata.has(path)) return quizMetadata.get(path);
    const pending = fetch('/' + path.split('/').map(encodeURIComponent).join('/'), { credentials: 'same-origin' })
      .then(response => response.ok ? response.json() : null)
      .then(data => {
        if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
        const title = typeof data.titre === 'string' ? data.titre.trim().slice(0, 180) : '';
        const source = typeof data.source === 'string' ? data.source.trim().replace(/^\/+/, '') : '';
        const safeSource = /^cours\/(?:arabe|francais)\/(?:TC|1BAC|2BAC)\/[A-Za-z0-9_\-./\u0600-\u06FF ()']+\.pdf$/i.test(source) &&
          !source.split('/').includes('..');
        // Keep the decoded repository path: openPreview() accepts the same path shape as lesson cards.
        return { title, source: safeSource ? '/' + source : '' };
      })
      .catch(() => null);
    quizMetadata.set(path, pending);
    pending.then(metadata => { quizMetadata.set(path, metadata); schedule(); });
    return pending;
  }

  function average(items) {
    return items.length ? Math.round(items.reduce((sum, a) => sum + a.percentage, 0) / items.length) : 0;
  }
  function chartMarkup(items, t, fr) {
    if (!items.length) return '<p class="gs-pa-empty">' + t.noChart + '</p>';
    const shown = items.slice(-8);
    // Give screen-reader users the same date-and-score information shown visually.
    const chartSummary = shown.map((a, i) => {
      const date = new Date(a.date).toLocaleDateString(fr ? 'fr-MA' : 'ar-MA');
      return (fr ? 'Tentative ' : 'المحاولة ') + (i + 1) + ': ' + date + ', ' + a.percentage + '%';
    }).join('; ');
    const width = 620, height = 190, left = 34, right = 12, top = 14, bottom = 32;
    const plotH = height - top - bottom;
    const gap = 12;
    const barW = Math.min(48, (width - left - right - gap * (shown.length - 1)) / shown.length);
    const totalW = shown.length * barW + (shown.length - 1) * gap;
    const startX = left + Math.max(0, (width - left - right - totalW) / 2);
    let bars = '';
    shown.forEach((a, i) => {
      const value = Math.max(0, Math.min(100, a.percentage));
      const bh = plotH * value / 100;
      const x = startX + i * (barW + gap);
      const y = top + plotH - bh;
      const date = new Date(a.date).toLocaleDateString(fr ? 'fr-MA' : 'ar-MA');
      bars += '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + barW.toFixed(1) +
        '" height="' + bh.toFixed(1) + '" rx="6" class="gs-pa-bar"><title>' + esc(t.date + ' ' + date + ': ' + value + '%') +
        '</title></rect><text x="' + (x + barW / 2).toFixed(1) + '" y="' + Math.max(top + 10, y - 5).toFixed(1) +
        '" text-anchor="middle" class="gs-pa-value">' + value + '%</text><text x="' + (x + barW / 2).toFixed(1) + '" y="' + (height - 10) +
        '" text-anchor="middle" class="gs-pa-axis">' + (i + 1) + '</text>';
    });
    const grid = [0, 50, 100].map(v => {
      const y = top + plotH - plotH * v / 100;
      return '<line x1="' + left + '" y1="' + y + '" x2="' + (width - right) +
        '" y2="' + y + '" class="gs-pa-grid"/><text x="25" y="' + (y + 4) +
        '" text-anchor="end" class="gs-pa-axis">' + v + '</text>';
    }).join('');
    const rows = shown.map((a, i) => {
      const date = new Date(a.date).toLocaleString(fr ? 'fr-MA' : 'ar-MA');
      return '<tr><th scope="row">' + (i + 1) + '</th><td>' + esc(date) + '</td><td>' + a.percentage + '%</td></tr>';
    }).join('');
    return '<div class="gs-pa-chart-wrap"><svg class="gs-pa-chart" viewBox="0 0 ' + width + ' ' + height +
      '" role="img" aria-label="' + esc(t.chart + '. ' + chartSummary) + '">' + grid + bars + '</svg></div>' +
      '<details class="gs-pa-chart-details"><summary>' + esc(t.details) + '</summary>' +
      '<div class="gs-pa-table-wrap"><table><thead><tr><th scope="col">' + esc(t.attemptNumber) +
      '</th><th scope="col">' + esc(t.date) + '</th><th scope="col">' + esc(t.score) +
      '</th></tr></thead><tbody>' + rows + '</tbody></table></div></details>';
  }
  function quizBreakdownMarkup(attempts, t, fr) {
    const groups = new Map();
    attempts.forEach(attempt => {
      const id = String(attempt.quizId || '').trim();
      if (!id) return;
      if (!groups.has(id)) groups.set(id, []);
      groups.get(id).push(attempt);
    });
    const allRows = Array.from(groups.entries()).map(([id, items]) => {
      const ordered = items.slice().sort((a, b) => a.date - b.date);
      const mean = average(ordered);
      const best = ordered.reduce((value, item) => Math.max(value, item.percentage), 0);
      const latest = ordered[ordered.length - 1];
      const change = latest.percentage - ordered[0].percentage;
      const progress = ordered.length < 2 ? t.quizNotEnough : change > 0
        ? t.quizImproved + ' +' + change + ' pts' : change < 0
          ? t.quizDeclined + ' ' + change + ' pts' : t.quizStable + ' (0 pts)';
      const rawName = id.split('/').pop().replace(/\.json$/i, '').replace(/[_-]+/g, ' ');
      const name = rawName.length > 64 ? rawName.slice(0, 61) + '…' : rawName;
      return { id, name, count: ordered.length, mean, best, latest: latest.percentage, progress, date: latest.date };
    }).sort((a, b) => a.mean - b.mean || a.latest - b.latest || a.name.localeCompare(b.name));
    const rows = allRows.slice(0, 8);
    if (!rows.length) return '';
    rows.forEach(row => { const key = row.id.replace(/^\/+/, ''); if (!quizMetadata.has(key)) loadQuizMetadata(row.id); row.metadata = quizMetadata.get(key) || null; });
    const scope = '<p class="gs-pa-quiz-scope">' + esc(t.quizScope) + ' ' + rows.length + ' ' + esc(t.quizScopeSuffix) + ' ' + allRows.length + ' ' + esc(t.quizScopeOrder) + '</p>';
    return '<div class="gs-pa-quiz-breakdown">' + scope + rows.map(row => {
      const meta = row.metadata && typeof row.metadata.then !== 'function' ? row.metadata : null;
      const displayName = meta && meta.title ? meta.title : row.name;
      const lessonAction = meta && meta.source
        ? '<button type="button" class="gs-pa-open-lesson" data-open-lesson="' + esc(meta.source) + '">' + esc(t.openLesson) + '</button>'
        : '';
      return '<article class="gs-pa-quiz-row"><div class="gs-pa-quiz-name" title="' + esc(displayName) + '">' + esc(displayName) +
      '</div>' + (meta && meta.source ? '<div class="gs-pa-lesson-label">' + esc(t.linkedLesson) + '</div>' : '') +
      '<div class="gs-pa-quiz-stats"><span>' + t.quizAttempts + ': <strong>' + row.count +
      '</strong></span><span>' + t.quizAverage + ': <strong>' + row.mean + '%</strong></span>' +
      '<span>' + t.quizBest + ': <strong>' + row.best + '%</strong></span><span>' + t.quizLatest +
      ': <strong>' + row.latest + '%</strong></span><span>' + t.quizProgress + ': <strong>' + esc(row.progress) + '</strong></span></div><div class="gs-pa-quiz-track" role="img" aria-label="' +
      esc(displayName + ': ' + row.mean + '%') + '"><i style="width:' + row.mean + '%"></i></div>' +
      lessonAction + '</article>';
    }).join('') + '</div>';
  }

  function buildFocus(data, attempts, t, fr) {
    const groups = new Map();
    attempts.forEach(a => {
      const quizId = String(a.quizId || '');
      if (!quizId || !Array.isArray(a.mistakes)) return;
      a.mistakes.forEach(m => {
        if (!m || typeof m.question !== 'string' || !m.question.trim() ||
            typeof m.selected !== 'string' || !m.selected.trim() ||
            typeof m.correct !== 'string' || !m.correct.trim() ||
            m.selected.trim() === m.correct.trim()) return;
        const question = m.question.replace(/\s+/g, ' ').trim();
        const key = quizId + '|' + (question.toLocaleLowerCase() || '__unknown__');
        if (!groups.has(key)) groups.set(key, { quizId, question, errors: 0, lastDate: 0, scores: [] });
        const group = groups.get(key);
        group.errors += 1;
        group.lastDate = Math.max(group.lastDate, Number(m.date) || a.date || 0);
      });
    });
    groups.forEach(group => {
      group.scores = attempts.filter(a => String(a.quizId || '') === group.quizId).map(a => a.percentage);
      group.mean = average(group.scores);
    });
    const focus = Array.from(groups.values())
      .sort((a, b) => b.errors - a.errors || a.mean - b.mean || b.lastDate - a.lastDate)
      .slice(0, 3);
    if (!focus.length) {
      return '<div class="gs-pa-no-focus"><span>🌿</span><p>' + t.noWeak + '</p><a href="#quiz">' + t.goQuiz + ' ←</a></div>';
    }
    return '<div class="gs-pa-focus-list">' + focus.map((g, i) => {
      const preview = g.question ? (g.question.length > 150 ? g.question.slice(0, 147) + '…' : g.question) : t.question;
      return '<article class="gs-pa-focus-item"><div class="gs-pa-focus-rank">' + (i + 1) +
        '</div><div class="gs-pa-focus-copy"><strong>' + esc(preview) +
        '</strong><span>' + t.mean + ': ' + g.mean + '% · ' + g.errors + ' ' + t.errors +
        '</span></div><button type="button" class="gs-pa-review" data-review-quiz="' + esc(g.quizId) +
        '">' + t.review + '</button></article>';
    }).join('') + '</div>';
  }

  function render() {
    const dashboard = document.getElementById('panel-dashboard');
    if (!dashboard || !dashboard.classList.contains('active')) return;
    const data = getData();
    if (!data) {
      const old = document.getElementById(ROOT_ID);
      if (old) old.remove();
      return;
    }
    const fr = isFrench(), t = fr ? TEXT.fr : (isEnglish() ? Object.fromEntries(Object.entries(TEXT.ar).map(([key, value]) => [key, englishText(value)])) : TEXT.ar);
    const attempts = validAttempts(data);
    const allAverage = average(attempts);
    const recentFive = attempts.slice(-5);
    const previousFive = attempts.slice(-10, -5);
    const recentAverage = average(recentFive);
    const delta = recentFive.length === 5 && previousFive.length === 5
      ? recentAverage - average(previousFive) : null;
    const best = attempts.reduce((m, a) => Math.max(m, a.percentage), 0);
    const lastAttemptDate = attempts.length ? new Date(attempts[attempts.length - 1].date).toLocaleDateString(fr ? 'fr-MA' : 'ar-MA') : '';
    const trend = delta === null ? t.noTrend : delta > 0
      ? t.trendUp + ' +' + delta : delta < 0 ? t.trendDown + ' ' + delta : t.trendFlat;
    const signature = JSON.stringify({
      lang: fr,
      quizMetadata: attempts.map(a => {
        const key = String(a.quizId || '').trim().replace(/^\/+/, '');
        const meta = quizMetadata.get(key);
        return [key, meta && typeof meta.then !== 'function' ? meta.title : '', meta && typeof meta.then !== 'function' ? meta.source : ''];
      }),
      attempts: attempts.map(a => [a.attemptId, a.percentage, a.date, a.quizId,
        Array.isArray(a.mistakes) ? a.mistakes.map(m => m && typeof m === 'object' ? [
          m.question, m.selected, m.correct, m.date
        ] : m) : []])
    });
    const card = document.createElement('section');
    card.id = ROOT_ID;
    card.className = 'gs-performance-analytics';
    card.dir = fr ? 'ltr' : 'rtl';
    card.dataset.signature = signature;
    if (!attempts.length) {
      card.innerHTML = '<div class="gs-pa-heading"><div><span class="gs-pa-eyebrow">' + t.eyebrow +
        '</span><h3>' + t.title + '</h3><p>' + t.subtitle + '</p></div><span class="gs-pa-icon">📈</span></div>' +
        '<div class="gs-pa-no-focus"><span>🧪</span><p>' + t.empty + '</p><a href="#quiz">' + t.goQuiz + ' ←</a></div>';
    } else {
      const deltaText = delta === null ? t.noTrend : (delta > 0 ? '+' : '') + delta + ' ' + t.points;
      card.innerHTML = '<div class="gs-pa-heading"><div><span class="gs-pa-eyebrow">' + t.eyebrow +
        '</span><h3>' + t.title + '</h3><p>' + t.subtitle + '</p></div><span class="gs-pa-icon">📈</span></div>' +
        '<div class="gs-pa-metrics"><div><span>' + t.attempts + '</span><strong>' + attempts.length +
        '</strong></div><div><span>' + t.average + '</span><strong>' + allAverage + '%</strong></div>' +
        '<div><span>' + t.recent + '</span><strong>' + recentAverage + '%</strong><small>' + esc(trend) +
        '</small></div><div><span>' + t.best + '</span><strong>' + best + '%</strong></div><div><span>' + t.lastAttempt + '</span><strong class="gs-pa-date-metric">' + esc(lastAttemptDate) + '</strong></div></div>' +
        '<div class="gs-pa-section"><div class="gs-pa-section-head"><h4>' + t.chart +
        '</h4><p>' + t.chartHint + '</p></div>' + chartMarkup(attempts, t, fr) + '</div>' +
        '<div class="gs-pa-section"><div class="gs-pa-section-head"><h4>' + t.byQuiz +
        '</h4></div>' + quizBreakdownMarkup(attempts, t, fr) + '</div>' +
        '<div class="gs-pa-section"><div class="gs-pa-section-head"><h4>' + t.focus +
        '</h4><p>' + t.focusHint + '</p></div>' + buildFocus(data, attempts, t, fr) + '</div>';
      const deltaNode = card.querySelector('.gs-pa-metrics small');
      if (deltaNode && delta !== null) deltaNode.classList.add(delta > 0 ? 'is-up' : delta < 0 ? 'is-down' : 'is-flat');
    }
    const existing = document.getElementById(ROOT_ID);
    if (existing && existing.dataset.signature === signature) return;
    if (existing) existing.replaceWith(card);
    else {
      const anchor = dashboard.querySelector('.gs-learning-path') || dashboard.querySelector('.gs-daily-challenge');
      if (anchor) anchor.insertAdjacentElement('beforebegin', card);
      else dashboard.appendChild(card);
    }
    card.querySelectorAll('[data-open-lesson]').forEach(button => {
      button.addEventListener('click', function () {
        const source = this.getAttribute('data-open-lesson') || '';
        if (!/^\/cours\//.test(source) || source.split('/').includes('..')) return;
        if (typeof window.openPreview === 'function') window.openPreview(source);
        else if (typeof window.openFile === 'function') window.openFile(source);
      });
    });
    card.querySelectorAll('[data-review-quiz]').forEach(button => {
      button.addEventListener('click', function () {
        const latestData = getData();
        if (!latestData || !window.StudentSpace || typeof window.StudentSpace.retryMistakes !== 'function') return;
        const quizId = this.getAttribute('data-review-quiz');
        const stillOwned = validAttempts(latestData).some(a => String(a.quizId) === quizId);
        if (stillOwned) window.StudentSpace.retryMistakes(quizId);
      });
    });
  }


  const style = document.createElement('style');
  style.textContent = `
    .gs-performance-analytics{margin:1.25rem 0;padding:1.25rem;border:1px solid #dce9d8;border-radius:19px;background:linear-gradient(145deg,#f8fbf6,#fff);box-shadow:0 5px 18px rgba(24,57,37,.05);color:#294d36}
    .gs-pa-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:1rem;margin-bottom:1rem}
    .gs-pa-eyebrow{font-size:.7rem;font-weight:800;letter-spacing:.05em;color:#638c5e}
    .gs-pa-heading h3{margin:.25rem 0;color:#244d37;font-size:1.18rem}
    .gs-pa-heading p,.gs-pa-section-head p{margin:.2rem 0;color:#718074;font-size:.84rem;line-height:1.6}
    .gs-pa-icon{display:grid;place-items:center;flex:0 0 46px;width:46px;height:46px;border-radius:14px;background:#eaf4e7;font-size:1.55rem}
    .gs-pa-metrics{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:.65rem;margin:1rem 0}
    .gs-pa-metrics>div{display:flex;flex-direction:column;gap:.25rem;min-width:0;padding:.85rem;border:1px solid #e4ece1;border-radius:13px;background:#fff}
    .gs-pa-metrics span{color:#718074;font-size:.76rem;line-height:1.5}
    .gs-pa-metrics strong{color:#236b43;font-size:1.55rem;font-variant-numeric:tabular-nums}.gs-pa-metrics strong.gs-pa-date-metric{font-size:1rem;line-height:1.5}
    .gs-pa-metrics small{font-size:.72rem;line-height:1.5;color:#788579}
    .gs-pa-metrics small.is-up{color:#267344}.gs-pa-metrics small.is-down{color:#a45b32}
    .gs-pa-section{margin-top:1.2rem;padding:1rem;border:1px solid #e5ece2;border-radius:15px;background:rgba(255,255,255,.75)}
    .gs-pa-section-head h4{margin:0;color:#294d36;font-size:1rem}
    .gs-pa-chart-wrap{width:100%;overflow-x:auto}
    .gs-pa-chart{display:block;width:100%;min-width:300px;max-height:220px}
    .gs-pa-chart-details{margin-top:.55rem;color:#526b56;font-size:.8rem}
    .gs-pa-chart-details summary{display:flex;align-items:center;width:max-content;max-width:100%;min-height:44px;cursor:pointer;font-weight:700;padding:.35rem 0}
    .gs-pa-table-wrap{width:100%;overflow-x:auto;margin-top:.35rem}
    .gs-pa-chart-details table{width:100%;border-collapse:collapse;font-size:.78rem;text-align:start}
    .gs-pa-chart-details th,.gs-pa-chart-details td{padding:.5rem .65rem;border-bottom:1px solid #e5ece2;text-align:start;white-space:nowrap}
    .gs-pa-chart-details thead th{color:#526b56;background:#f3f7f1}
    .gs-pa-chart-details tbody th{font-weight:700}
    .gs-pa-grid{stroke:#e7eee4;stroke-width:1;stroke-dasharray:4 4}
    .gs-pa-axis{fill:#718074;font-size:11px}
    .gs-pa-value{fill:#294d36;font-size:10px;font-weight:800}
    .gs-pa-bar{fill:#69a66a}
    .gs-pa-quiz-breakdown{display:grid;gap:.65rem;margin-top:.8rem}
    .gs-pa-quiz-scope{margin:0;color:#718074;font-size:.76rem;line-height:1.6}
    .gs-pa-quiz-row{min-width:0;padding:.8rem;border:1px solid #e6ede3;border-radius:12px;background:#fff}
    .gs-pa-quiz-name{min-width:0;color:#294d36;font-size:.88rem;font-weight:800;line-height:1.5;overflow-wrap:anywhere;white-space:normal}
    .gs-pa-quiz-stats{display:flex;flex-wrap:wrap;gap:.35rem .9rem;margin:.45rem 0;color:#718074;font-size:.74rem}
    .gs-pa-quiz-stats strong{color:#236b43;font-variant-numeric:tabular-nums}
    .gs-pa-quiz-track{height:7px;overflow:hidden;border-radius:99px;background:#eaf0e7}
    .gs-pa-quiz-track i{display:block;height:100%;border-radius:inherit;background:#69a66a}
    .gs-pa-lesson-label{margin:.25rem 0;color:#718074;font-size:.74rem}.gs-pa-open-lesson{display:inline-flex;align-items:center;justify-content:center;min-height:44px;margin-top:.6rem;padding:.55rem .8rem;border:1px solid #b9d4b5;border-radius:8px;background:#f3f8f0;color:#236b43;font:inherit;font-size:.76rem;font-weight:700;cursor:pointer}html.gs-dark .gs-pa-lesson-label{color:#b8c9b8}html.gs-dark .gs-pa-open-lesson{background:#263b29;border-color:#49694b;color:#bce5b8}
    .gs-pa-focus-list{display:grid;gap:.6rem;margin-top:.8rem}
    .gs-pa-focus-item{display:flex;align-items:center;gap:.7rem;padding:.8rem;border:1px solid #e6ede3;border-radius:12px;background:#fff}
    .gs-pa-focus-rank{display:grid;place-items:center;flex:0 0 32px;width:32px;height:32px;border-radius:10px;background:#edf5e9;color:#32633b;font-weight:800}
    .gs-pa-focus-copy{display:flex;flex:1;min-width:0;flex-direction:column;gap:.15rem}
    .gs-pa-focus-copy strong{font-size:.88rem;color:#294d36}
    .gs-pa-focus-copy span{font-size:.75rem;color:#718074;line-height:1.5}
    .gs-pa-review{min-height:44px;padding:.55rem .85rem;border:0;border-radius:9px;background:#236b43;color:#fff;font:inherit;font-size:.76rem;font-weight:700;cursor:pointer}
    .gs-pa-review:hover{background:#194e31}
    .gs-pa-no-focus,.gs-pa-empty{display:flex;align-items:center;gap:.8rem;padding:.9rem;border:1px dashed #d9e6d5;border-radius:12px;color:#68796b;line-height:1.7}
    .gs-pa-no-focus>span{font-size:1.45rem}.gs-pa-no-focus p{flex:1;margin:0}
    .gs-pa-no-focus a{display:inline-flex;align-items:center;min-height:44px;color:#236b43;font-weight:700;text-decoration:none;white-space:nowrap}
    .gs-performance-analytics :is(button,summary,a):focus-visible{outline:3px solid #1d6fd8;outline-offset:3px;border-radius:8px}
    html.gs-dark .gs-performance-analytics :is(button,summary,a):focus-visible{outline-color:#91c5ff}
    html.gs-dark .gs-performance-analytics{background:linear-gradient(145deg,#17251a,#1b261c);border-color:#38543a;color:#dce9dc}
    html.gs-dark .gs-pa-heading h3,html.gs-dark .gs-pa-section-head h4,html.gs-dark .gs-pa-focus-copy strong,html.gs-dark .gs-pa-quiz-name{color:#dce9dc}
    html.gs-dark .gs-pa-heading p,html.gs-dark .gs-pa-section-head p,html.gs-dark .gs-pa-metrics span,html.gs-dark .gs-pa-focus-copy span,html.gs-dark .gs-pa-no-focus,html.gs-dark .gs-pa-empty{color:#b8c9b8}
    html.gs-dark .gs-pa-metrics>div,html.gs-dark .gs-pa-section,html.gs-dark .gs-pa-focus-item,html.gs-dark .gs-pa-quiz-row{background:#1d2c20;border-color:#38543a}
    html.gs-dark .gs-pa-metrics strong,html.gs-dark .gs-pa-quiz-stats strong{color:#9fd89a}
    html.gs-dark .gs-pa-quiz-stats{color:#b8c9b8}html.gs-dark .gs-pa-quiz-track{background:#354a37}
    html.gs-dark .gs-pa-quiz-scope{color:#b8c9b8}
    html.gs-dark .gs-pa-axis{fill:#b8c9b8}html.gs-dark .gs-pa-value{fill:#e0eee0}.gs-pa-bar{fill:#78b878}
    html.gs-dark .gs-pa-chart-details{color:#c5d8c5}
    html.gs-dark .gs-pa-chart-details th,html.gs-dark .gs-pa-chart-details td{border-color:#38543a}
    html.gs-dark .gs-pa-chart-details thead th{color:#c5d8c5;background:#263b29}
    @media(min-width:651px) and (max-width:900px){.gs-pa-metrics{grid-template-columns:repeat(3,minmax(0,1fr))}}
    @media(max-width:650px){.gs-pa-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.gs-pa-focus-item{align-items:flex-start;flex-wrap:wrap}.gs-pa-review{margin-inline-start:2.5rem}}
    @media(max-width:420px){.gs-performance-analytics{padding:.85rem}.gs-pa-section{padding:.75rem}.gs-pa-heading h3{font-size:1.03rem}}
  `;
  document.head.appendChild(style);

  let queued = false;
  function schedule() {
    if (queued) return;
    queued = true;
    window.setTimeout(function () { queued = false; render(); }, 100);
  }
  function init() {
    const root = document.getElementById('student-space-content');
    if (!root) return;
    new MutationObserver(function (records) {
      const relevant = records.some(function (record) {
        const target = record.target.nodeType === 1 ? record.target : record.target.parentElement;
        if (target && target.closest('#' + ROOT_ID)) return false;
        return Array.from(record.addedNodes).concat(Array.from(record.removedNodes)).some(function (node) {
          return node.nodeType === 1 && node.id !== ROOT_ID && !node.closest('#' + ROOT_ID);
        });
      });
      if (relevant) schedule();
    }).observe(root, { childList: true, subtree: true });
    document.addEventListener('gosvt:auth-changed', schedule);
    document.addEventListener('click', function (event) {
      if (event.target.closest && event.target.closest('.lang-switcher')) schedule();
    });
    window.addEventListener('storage', schedule);
    schedule();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
