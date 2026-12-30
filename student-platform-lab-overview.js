/* Unified progress view for the standalone labs and guided experiments inside the student space. */
(function () {
  'use strict';
  const LABS = Object.freeze([
    Object.freeze({
      id: 'physiology',
      kind: 'page',
      title: 'مختبر وظائف الأعضاء',
      shortTitle: 'مختبر الوظائف',
      description: 'رحلة تفاعلية في الجهاز الهضمي والتنفسي مع اختبار قصير بعد كل مسار.',
      page: '/student-physiology-lab.html',
      color: 'rose',
      items: Object.freeze([
        Object.freeze({ key: 'physiology:digestive', label: 'الجهاز الهضمي', total: 5, unit: 'مراحل', page: '/student-physiology-lab.html?system=digestive' }),
        Object.freeze({ key: 'physiology:respiratory', label: 'الجهاز التنفسي', total: 4, unit: 'مراحل', page: '/student-physiology-lab.html?system=respiratory' })
      ])
    }),
    Object.freeze({
      id: 'molecular',
      kind: 'page',
      title: 'مختبر الخلية والوراثة',
      shortTitle: 'مختبر الخلية والوراثة',
      description: 'استكشف مكوّنات الخلايا وجزيء DNA في نماذج ثلاثية الأبعاد مع بديل تفاعلي.',
      page: '/student-molecular-lab.html',
      color: 'lilac',
      items: Object.freeze([
        Object.freeze({ key: 'molecular:plant', label: 'الخلية النباتية', total: 6, unit: 'عناصر', page: '/student-molecular-lab.html?model=plant' }),
        Object.freeze({ key: 'molecular:animal', label: 'الخلية الحيوانية', total: 5, unit: 'عناصر', page: '/student-molecular-lab.html?model=animal' }),
        Object.freeze({ key: 'molecular:dna', label: 'جزيء DNA', total: 3, unit: 'أجزاء', page: '/student-molecular-lab.html?model=dna' })
      ])
    }),
    Object.freeze({
      id: 'guided',
      kind: 'guided',
      title: 'التجارب الموجهة',
      shortTitle: 'تجربة موجهة',
      description: 'خمس تجارب افتراضية موجهة؛ سجّل ثلاث حالات مختلفة في كل تجربة لتُحتسب منجزة.',
      page: null,
      color: 'sage',
      items: Object.freeze([
        Object.freeze({ key: 'guided:genetics', resourceKey: 'lab:genetics', actionId: 'genetics', label: 'مختبر الوراثة', total: 3, unit: 'حالات' }),
        Object.freeze({ key: 'guided:photosynthesis', resourceKey: 'lab:photosynthesis', actionId: 'photosynthesis', label: 'ورقة خضراء، تجربة حيّة', total: 3, unit: 'حالات' }),
        Object.freeze({ key: 'guided:soil', resourceKey: 'lab:soil', actionId: 'soil', label: 'ماذا تخفي التربة؟', total: 3, unit: 'حالات' }),
        Object.freeze({ key: 'guided:enzyme', resourceKey: 'lab:enzyme', actionId: 'enzyme', label: 'مختبر الإنزيمات', total: 3, unit: 'حالات' }),
        Object.freeze({ key: 'guided:glycemia', resourceKey: 'lab:glycemia', actionId: 'glycemia', label: 'مختبر تنظيم تحلون الدم', total: 3, unit: 'حالات' })
      ])
    })
  ]);
  const ITEMS = {};
  const UNITS = {};
  LABS.forEach(lab => lab.items.forEach(item => {
    ITEMS[item.resourceKey || item.key] = { lab, item };
    UNITS[item.key] = { lab, item };
  }));
  const RELATED = Object.freeze({
    'physiology:digestive': Object.freeze({ queries: Object.freeze([]), stations: Object.freeze(['digestive-journey']) }),
    'physiology:respiratory': Object.freeze({ queries: Object.freeze([]), stations: Object.freeze([]) }),
    'molecular:plant': Object.freeze({ queries: Object.freeze(['النبات', 'الضوئي']), stations: Object.freeze(['cell-lab', 'photosynthesis-lab']) }),
    'molecular:animal': Object.freeze({ queries: Object.freeze([]), stations: Object.freeze(['cell-lab']) }),
    'molecular:dna': Object.freeze({ queries: Object.freeze(['وراث']), stations: Object.freeze(['dna-pairing-lab', 'transcription-lab']) }),
    'guided:genetics': Object.freeze({ queries: Object.freeze(['وراث']), stations: Object.freeze(['genetics-lab', 'dna-pairing-lab']) }),
    'guided:photosynthesis': Object.freeze({ queries: Object.freeze(['الضوئي', 'النبات']), stations: Object.freeze(['photosynthesis-lab']) }),
    'guided:soil': Object.freeze({ queries: Object.freeze(['التراب']), stations: Object.freeze([]) }),
    'guided:enzyme': Object.freeze({ queries: Object.freeze(['الإنزيم', 'التفاعلات']), stations: Object.freeze(['enzyme-lab', 'enzyme-factors-lab']) }),
    'guided:glycemia': Object.freeze({ queries: Object.freeze(['الهرموني', 'تحلون']), stations: Object.freeze([]) })
  });
  const LESSON_LABEL = Object.freeze({ cours: 'درس', private: 'درس تفاعلي', resumes: 'ملخص', exercices: 'تمرين' });

  function integer(value, min, max, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n)));
  }
  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  }
  function fold(value) {
    return String(value == null ? '' : value).normalize('NFKD').replace(/\p{M}/gu, '').replace(/[ـ]/g, '')
      .replace(/[أإآٱ]/g, 'ا').replace(/[ؤ]/g, 'و').replace(/[ئىي]/g, 'ي').replace(/[ة]/g, 'ه').toLowerCase();
  }
  function matchesResource(resource, query) {
    const domain = window.GoSVTPlatformDomain;
    if (domain && typeof domain.matchesSearch === 'function') return domain.matchesSearch(resource, query);
    const haystack = fold([resource.title, resource.original_title, resource.description, resource.topic].join(' '));
    return fold(query).split(/\s+/).filter(Boolean).every(word => haystack.includes(word));
  }
  function clip(value, limit) {
    const text = String(value == null ? '' : value);
    return text.length > limit ? text.slice(0, limit - 1) + '…' : text;
  }
  function buildRelated(resources) {
    const list = Array.isArray(resources) ? resources : [];
    const catalog = window.GoSVTLaboratoryCatalog;
    const related = {};
    Object.keys(RELATED).forEach(key => {
      const rule = RELATED[key];
      const seen = new Set();
      const matched = list.filter(resource => {
        if (!resource || !['cours', 'private', 'resumes', 'exercices', 'quiz'].includes(resource.type)) return false;
        if (!rule.queries.some(query => matchesResource(resource, query))) return false;
        const id = resource.id || resource.path;
        if (!id || seen.has(id)) return false;
        seen.add(id);
        return true;
      });
      const lessonRank = resource => ['cours', 'private', 'resumes', 'exercices'].indexOf(resource.type);
      const lessons = matched.filter(resource => resource.type !== 'quiz')
        .sort((a, b) => lessonRank(a) - lessonRank(b) || String(a.title).localeCompare(String(b.title), 'ar'))
        .slice(0, 2)
        .map(resource => ({ id: resource.id, title: resource.title || resource.original_title || '', type: resource.type }));
      const quizzes = matched.filter(resource => resource.type === 'quiz')
        .sort((a, b) => Number(String(b.title).includes('اختبر فهمك')) - Number(String(a.title).includes('اختبر فهمك')))
        .slice(0, 1)
        .map(resource => ({ id: resource.id, title: resource.title || '' }));
      const stations = rule.stations.map(id => catalog && catalog.byId ? catalog.byId[id] : null).filter(Boolean).slice(0, 2)
        .map(station => ({ id: station.id, title: station.title }));
      related[key] = { lessons, quiz: quizzes[0] || null, stations };
    });
    return related;
  }
  function renderRelated(key, related) {
    const entry = related && related[key];
    if (!entry) return '';
    const parts = [];
    (entry.lessons || []).forEach(resource => {
      parts.push('<button type="button" class="sp-lab-related-link" data-sp-action="open" data-id="' + escapeHtml(resource.id) + '">' + escapeHtml(LESSON_LABEL[resource.type] || 'مورد') + ': ' + escapeHtml(clip(resource.title, 44)) + '</button>');
    });
    if (entry.quiz) parts.push('<button type="button" class="sp-lab-related-link is-quiz" data-sp-action="practice" data-id="' + escapeHtml(entry.quiz.id) + '">تدريب مرتبط: ' + escapeHtml(clip(entry.quiz.title, 44)) + '</button>');
    (entry.stations || []).forEach(station => {
      parts.push('<a class="sp-lab-related-link is-station" href="/laboratory.html#' + encodeURIComponent(station.id) + '" target="_blank" rel="noopener">محطة: ' + escapeHtml(clip(station.title, 36)) + '</a>');
    });
    return parts.length ? '<div class="sp-lab-related" data-lab-related="' + escapeHtml(key) + '">' + parts.join('') + '</div>' : '';
  }
  function blankSummary() {
    const summary = {};
    LABS.forEach(lab => lab.items.forEach(item => {
      summary[item.key] = { completed: false, bestScore: null, bestTotal: null, trials: 0, checkAttempted: false, checkPassed: false };
    }));
    const catalog = window.GoSVTLaboratoryCatalog;
    if (catalog && Array.isArray(catalog.stations)) catalog.stations.forEach(station => {
      summary['laboratory:' + station.id] = { completed: false };
    });
    return summary;
  }
  function stationIdFrom(event) {
    if (!event || event.event_kind !== 'lab' || typeof event.resource_key !== 'string') return null;
    const match = /^laboratory:([a-z0-9-]+)$/.exec(event.resource_key);
    if (!match) return null;
    const stationId = match[1];
    const catalog = window.GoSVTLaboratoryCatalog;
    if (catalog && catalog.byId && !catalog.byId[stationId]) return null;
    const payload = event.payload;
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
    if (payload.source !== 'laboratory' || payload.kind !== 'station-completion' || payload.station !== stationId) return null;
    return stationId;
  }
  function stationTotal() {
    const catalog = window.GoSVTLaboratoryCatalog;
    const total = catalog && Array.isArray(catalog.stations) ? catalog.stations.length : 0;
    return total > 0 ? total : 21;
  }
  function guidedSignature(item, payload) {
    const parameters = payload.parameters;
    if (!parameters || typeof parameters !== 'object' || Array.isArray(parameters)) return null;
    if (item.actionId === 'genetics') {
      const mother = String(parameters.mother || '');
      const father = String(parameters.father || '');
      if (!['AA', 'Aa', 'aa'].includes(mother) || !['AA', 'Aa', 'aa'].includes(father)) return null;
      return mother + '|' + father;
    }
    if (item.actionId === 'soil') {
      const sand = Number(parameters.sand);
      if (!Number.isFinite(sand)) return null;
      return String(integer(sand, 0, 100, 0));
    }
    if (item.actionId === 'enzyme') {
      const temperature = Number(parameters.temperature);
      const ph = Number(parameters.ph);
      const substrate = Number(parameters.substrate);
      if (![temperature, ph, substrate].every(Number.isFinite)) return null;
      return [integer(temperature, 0, 60, 0), integer(ph, 0, 14, 0), integer(substrate, 0, 100, 0)].join('|');
    }
    if (item.actionId === 'glycemia') {
      const glucose = Number(parameters.glucose);
      const insulin = Number(parameters.insulin);
      const glucagon = Number(parameters.glucagon);
      if (![glucose, insulin, glucagon].every(Number.isFinite)) return null;
      const clampedGlucose = Math.round(Math.min(2.2, Math.max(0.4, glucose)) * 10) / 10;
      return [clampedGlucose.toFixed(1), integer(insulin, 0, 100, 0), integer(glucagon, 0, 100, 0)].join('|');
    }
    if (item.actionId === 'photosynthesis') {
      const light = Number(parameters.light);
      const co2 = Number(parameters.co2);
      const temperature = Number(parameters.temperature);
      if (![light, co2, temperature].every(Number.isFinite)) return null;
      return [integer(light, 0, 100, 0), integer(co2, 0, 1200, 0), integer(temperature, 0, 50, 0)].join('|');
    }
    return null;
  }
  function summarize(events) {
    const summary = blankSummary();
    const stationIds = new Set();
    if (!Array.isArray(events)) {
      summary['laboratory:stations'] = { completed: false, visited: 0, total: stationTotal() };
      return summary;
    }
    const guidedSets = {};
    events.forEach(event => {
      const stationId = stationIdFrom(event);
      if (stationId) { stationIds.add(stationId); return; }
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
      } else if (item.key.startsWith('guided:')) {
        if (payload.source === 'guided-check' && payload.kind === 'understanding-check' && payload.lab === item.actionId) {
          if (Number.isInteger(payload.selected) && payload.selected >= 0 && payload.selected <= 2) {
            status.checkAttempted = true;
            if (payload.correct === true) status.checkPassed = true;
          }
          return;
        }
        const signature = guidedSignature(item, payload);
        if (signature === null) return;
        const set = guidedSets[item.key] || (guidedSets[item.key] = new Set());
        set.add(signature);
        status.trials = Math.min(30, set.size);
        if (status.trials >= item.total) status.completed = true;
      }
    });
    const stationCount = stationTotal();
    const visited = Math.min(stationCount, stationIds.size);
    const catalog = window.GoSVTLaboratoryCatalog;
    if (catalog && Array.isArray(catalog.stations)) catalog.stations.forEach(station => {
      summary['laboratory:' + station.id].completed = stationIds.has(station.id);
    });
    summary['laboratory:stations'] = { completed: visited >= stationCount, visited, total: stationCount };
    return summary;
  }
  function statusLabel(status, item) {
    if (item.key.startsWith('guided:')) {
      if (status.completed && status.checkPassed) return 'مكتمل · ' + item.total + '/' + item.total + ' ' + item.unit + ' · فهم متحقق';
      if (status.completed) return 'مكتمل · ' + item.total + '/' + item.total + ' ' + item.unit;
      if (status.trials > 0) return status.trials + ' / ' + item.total + ' ' + item.unit;
      return 'لم تُسجّل ' + item.unit;
    }
    if (status.completed && status.bestScore !== null) return 'مكتمل · أفضل نتيجة ' + status.bestScore + '/' + status.bestTotal;
    if (status.completed) return 'مكتمل';
    if (status.bestScore !== null) return 'أفضل نتيجة ' + status.bestScore + '/' + status.bestTotal;
    return 'لم يُسجَّل بعد';
  }
  function totalUnits() {
    return LABS.reduce((sum, lab) => sum + lab.items.length, 0);
  }
  function renderOverview(events, resources) {
    const summary = summarize(events);
    const related = buildRelated(resources);
    const total = totalUnits();
    const completed = LABS.reduce((sum, lab) => sum + lab.items.filter(item => summary[item.key].completed).length, 0);
    const stations = summary['laboratory:stations'];
    const stationStatus = stations.visited ? stations.visited + ' / ' + stations.total + ' محطة منجزة' : 'لم تُنجز محطات بعد';
    return '<section class="sp-panel sp-digital-labs" data-digital-labs>' +
      '<div class="sp-section-heading"><div><h2>المختبرات والتجارب العلمية الرقمية</h2><p>الهضم والتنفس والخلايا والوراثة والتجارب الموجهة ضمن نفس مسار تعلّمك.</p></div><span class="sp-mini-pill">' + completed + ' / ' + total + ' وحدات مكتملة</span></div>' +
      '<div class="sp-digital-lab-grid">' +
      LABS.map(lab => {
        const mark = lab.id === 'physiology' ? 'و' : lab.id === 'molecular' ? 'خ' : 'ت';
        return '<article class="sp-digital-lab" data-digital-lab="' + lab.id + '">' +
          '<div class="sp-digital-lab-head"><span class="sp-digital-lab-mark ' + lab.color + '" aria-hidden="true">' + mark + '</span><div><h3>' + escapeHtml(lab.title) + '</h3><p>' + escapeHtml(lab.description) + '</p></div></div>' +
          '<ul class="sp-digital-lab-items">' + lab.items.map(item => {
            const status = summary[item.key];
            const action = lab.kind === 'guided'
              ? '<button type="button" class="sp-digital-lab-item-open" data-sp-action="lab" data-id="' + item.actionId + '" data-lab-open="' + item.key + '" aria-label="فتح ' + escapeHtml(item.label) + '">افتح</button>'
              : '';
            return '<li class="sp-digital-lab-item' + (status.completed ? ' is-done' : '') + '" data-lab-unit="' + item.key + '"><span><b>' + escapeHtml(item.label) + '</b><small>' + item.total + ' ' + escapeHtml(item.unit) + '</small></span><div class="sp-digital-lab-item-meta"><strong>' + escapeHtml(statusLabel(status, item)) + '</strong>' + action + '</div>' + renderRelated(item.key, related) + '</li>';
          }).join('') + '</ul>' +
          (lab.page ? '<div class="sp-dialog-actions"><a class="sp-button primary" href="' + escapeHtml(lab.page) + '" target="_blank" rel="noopener" data-lab-open="' + lab.id + '">افتح المختبر</a></div>' : '') +
          '</article>';
      }).join('') +
      '</div>' +
      '<article class="sp-lab-stations-card" data-lab-stations-summary>' +
      '<div><h3>مختبر المحطات العلمية</h3><p>' + (stations.completed ? 'أكملت جميع محطات المختبر العلمي الـ' + stations.total + '.' : 'تقدمك في ' + stations.total + ' محطة تفاعلية مرتبطة بالدروس داخل مختبر المحطات.') + '</p></div>' +
      '<div class="sp-lab-stations-card-meta"><strong>' + escapeHtml(stationStatus) + '</strong><a class="sp-button" href="/laboratory.html" target="_blank" rel="noopener" data-lab-open="laboratory">افتح المختبر</a></div>' +
      '</article>' +
      '<p class="sp-lab-expanded-note">تظهر الإنجازات بعد اكتمال المسار أو النموذج أو الاختبار، أو بعد تسجيل ثلاث حالات مختلفة في تجربة موجهة، وتُزامن مع حسابك عند توفره. المحاكاة تعليمية وليست قياسات مخبرية.</p>' +
      '</section>';
  }
  function labsForResource(resource) {
    if (!resource || !['cours', 'private', 'resumes', 'exercices'].includes(resource.type)) return [];
    const matches = [];
    Object.keys(RELATED).forEach(key => {
      if (!RELATED[key].queries.some(query => matchesResource(resource, query))) return;
      const found = UNITS[key];
      if (!found) return;
      matches.push({
        key,
        kind: found.lab.kind,
        labId: found.lab.id,
        labTitle: found.lab.title,
        actionId: found.item.actionId || null,
        page: found.item.page || found.lab.page || null,
        label: found.item.label
      });
    });
    return matches.sort((a, b) => Number(b.kind === 'guided') - Number(a.kind === 'guided'));
  }
  function stationsForResource(resource) {
    if (!resource || !['cours', 'private', 'resumes', 'exercices'].includes(resource.type)) return [];
    const catalog = window.GoSVTLaboratoryCatalog;
    if (!catalog || !Array.isArray(catalog.stations)) return [];
    const level = resource.level || resource.study_level;
    return catalog.stations
      .filter(station => station.query && (!level || station.level === level) && matchesResource(resource, station.query))
      .map(station => ({ key: 'laboratory:' + station.id, id: station.id, title: station.title }));
  }
  function renderLabLinks(resource, options) {
    const labs = labsForResource(resource);
    const compact = !!(options && options.compact);
    const stations = compact ? [] : stationsForResource(resource);
    if (!labs.length && !stations.length) return '';
    const list = compact ? labs.slice(0, 1) : labs;
    const parts = list.map(entry => {
      const attr = entry.kind === 'guided'
        ? 'data-sp-action="lab" data-id="' + escapeHtml(entry.actionId) + '"'
        : 'href="' + escapeHtml(entry.page) + '" target="_blank" rel="noopener"';
      const className = compact ? 'sp-course-lab-link' : 'sp-lab-related-link';
      const text = compact ? 'تجربة مرتبطة: ' + clip(entry.label, 30) : entry.label;
      if (entry.kind === 'guided') return '<button type="button" class="' + className + '" ' + attr + ' data-lab-resource="' + escapeHtml(entry.key) + '" title="' + escapeHtml(entry.labTitle) + '">' + escapeHtml(text) + '</button>';
      return '<a class="' + className + '" ' + attr + ' data-lab-resource="' + escapeHtml(entry.key) + '" title="' + escapeHtml(entry.labTitle) + '">' + escapeHtml(text) + '</a>';
    });
    stations.forEach(station => {
      parts.push('<a class="sp-lab-related-link is-station" href="/laboratory.html#' + encodeURIComponent(station.id) + '" target="_blank" rel="noopener" data-lab-station="' + escapeHtml(station.id) + '" data-lab-resource="' + escapeHtml(station.key) + '" title="' + escapeHtml(station.title) + '">محطة: ' + escapeHtml(clip(station.title, 36)) + '</a>');
    });
    const id = escapeHtml(resource.id || resource.path || '');
    return compact
      ? '<div class="sp-course-lab" data-resource-labs="' + id + '">' + parts.join('') + '</div>'
      : '<div class="sp-resource-labs" data-resource-labs="' + id + '"><span>جرّب الفكرة في المختبر</span>' + parts.join('') + '</div>';
  }
  function renderProgress(events) {
    const summary = summarize(events);
    const total = totalUnits();
    const done = [];
    const stations = summary['laboratory:stations'];
    const stationStatus = stations.visited ? stations.visited + ' / ' + stations.total + ' محطة منجزة' : 'لم تُنجز محطات بعد';
    LABS.forEach(lab => lab.items.forEach(item => {
      if (summary[item.key].completed) done.push({ lab, item, status: summary[item.key] });
    }));
    return '<section class="sp-panel sp-digital-progress-panel" data-digital-progress>' +
      '<div class="sp-section-heading"><div><h2>إنجازات المختبرات الرقمية</h2><p>المختبران الرقميان والتجارب الموجهة، بنفس مفهوم تأكيد الإنجاز المستعمل في محطات المختبر.</p></div><span class="sp-mini-pill">' + done.length + ' / ' + total + '</span></div>' +
      (done.length
        ? '<div class="sp-digital-progress-list">' + done.map(entry => {
          const content = '<span><b>' + escapeHtml(entry.item.label) + '</b><small>' + escapeHtml(entry.lab.title) + '</small></span><strong>' + escapeHtml(statusLabel(entry.status, entry.item)) + '</strong>';
          const page = entry.item.page || entry.lab.page;
          if (page) return '<a class="sp-digital-progress-item" href="' + escapeHtml(page) + '" target="_blank" rel="noopener" data-lab-progress-unit="' + entry.item.key + '">' + content + '</a>';
          return '<button type="button" class="sp-digital-progress-item" data-sp-action="lab" data-id="' + entry.item.actionId + '" data-lab-progress-unit="' + entry.item.key + '">' + content + '</button>';
        }).join('') + '</div>'
        : '<div class="sp-suggestion"><strong>ابدأ بوحدة واحدة.</strong>أكمل مسارًا في مختبر وظائف الأعضاء، أو نموذجًا في مختبر الخلية والوراثة، أو سجّل ثلاث حالات في تجربة موجهة ليظهر إنجازك هنا.</div>') +
      '<div class="sp-lab-stations-progress" data-lab-stations-progress><span><b>مختبر المحطات العلمية</b><small>' + escapeHtml(stationStatus) + '</small></span><a class="sp-button" href="/laboratory.html" target="_blank" rel="noopener" data-lab-open="laboratory">فتح المختبر</a></div>' +
      '<div class="sp-dialog-actions" style="margin-top:15px">' + LABS.map(lab => lab.page
        ? '<a class="sp-button" href="' + escapeHtml(lab.page) + '" target="_blank" rel="noopener">' + escapeHtml(lab.shortTitle) + '</a>'
        : '<button type="button" class="sp-button" data-sp-action="lab" data-id="' + lab.items[0].actionId + '">' + escapeHtml(lab.shortTitle) + '</button>').join('') + '</div>' +
      '</section>';
  }
  window.GoSVTPlatformLabOverview = Object.freeze({ labs: LABS, summarize, buildRelated, labsForResource, stationsForResource, renderLabLinks, renderOverview, renderProgress });
})();
