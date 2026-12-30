/* Local-first lab station progress for laboratory.html. Cloud sync uses the existing self-owned learning events contract. */
(function () {
  'use strict';
  const catalog = window.GoSVTLaboratoryCatalog;
  if (!catalog || !Array.isArray(catalog.stations)) return;
  const STATIONS = catalog.byId;
  const TOTAL = catalog.stations.length;
  const STORAGE_PREFIX = 'gosvt-laboratory-v1:';
  const NOTICE_KEY = 'gosvt-laboratory-notice';
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const client = window.supabaseClient || null;
  const refs = new Map();
  let activeUserId = null, activeScope = 'guest', state = blankState();
  let summary = null, nav = null, statusMessage = '', busy = new Set(), flushPromise = null, switchVersion = 0;
  const navLinks = new Map();

  function isArabic() { const lang = document.documentElement.lang; return lang !== 'fr' && lang !== 'en'; }
  function t(ar, fr) { return isArabic() ? ar : fr; }
  function blankState() { return { version: 1, stations: {}, pending: [] }; }
  function validDate(value) { return typeof value === 'string' && Number.isFinite(Date.parse(value)); }

  function cleanPending(row, uid) {
    if (!row || typeof row !== 'object' || row.student_id !== uid || row.event_kind !== 'lab') return null;
    if (typeof row.id !== 'string' || !UUID.test(row.id) || typeof row.resource_key !== 'string' || !row.resource_key.startsWith('laboratory:')) return null;
    const stationId = row.resource_key.slice('laboratory:'.length);
    if (!STATIONS[stationId]) return null;
    return {
      id: row.id,
      student_id: uid,
      event_kind: 'lab',
      resource_key: row.resource_key,
      payload: { station: stationId, source: 'laboratory', kind: 'station-completion' },
      occurred_at: validDate(row.occurred_at) ? row.occurred_at : new Date().toISOString()
    };
  }

  function cleanState(raw, uid) {
    const next = blankState();
    if (!raw || typeof raw !== 'object') return next;
    const stored = raw.stations && typeof raw.stations === 'object' ? raw.stations : {};
    Object.keys(stored).forEach(stationId => {
      if (!STATIONS[stationId]) return;
      const value = stored[stationId];
      if (!value || typeof value !== 'object') return;
      const entry = {};
      if (validDate(value.exploredAt)) entry.exploredAt = value.exploredAt;
      if (validDate(value.completedAt)) entry.completedAt = value.completedAt;
      if (Number.isInteger(value.attempts) && value.attempts > 0) entry.attempts = Math.min(value.attempts, 9999);
      if (typeof value.eventId === 'string' && UUID.test(value.eventId)) entry.eventId = value.eventId;
      if (value.synced === true) entry.synced = true;
      if (entry.completedAt || entry.exploredAt) next.stations[stationId] = entry;
    });
    if (uid && Array.isArray(raw.pending)) {
      next.pending = raw.pending.map(row => cleanPending(row, uid)).filter(Boolean).slice(-100);
    }
    return next;
  }

  function loadState(scope) {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_PREFIX + scope) || 'null');
      return cleanState(raw, scope === 'guest' ? null : scope);
    } catch (_) {
      return blankState();
    }
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_PREFIX + activeScope, JSON.stringify(state));
      return true;
    } catch (_) {
      return false;
    }
  }

  function lessonHref(station) {
    const query = String(station.query || '').trim();
    return query
      ? '/index.html?view=library&q=' + encodeURIComponent(query) + '#student-space'
      : '/index.html?view=learning#student-space';
  }

  function notifyPlatform(uid, event) {
    if (!uid || !event) return;
    try {
      localStorage.setItem(NOTICE_KEY, JSON.stringify({
        studentId: uid,
        stationId: String(event.payload?.station || ''),
        event: {
          id: event.id,
          student_id: event.student_id,
          event_kind: event.event_kind,
          resource_key: event.resource_key,
          payload: event.payload,
          occurred_at: event.occurred_at
        },
        savedAt: Date.now()
      }));
    } catch (_) { /* The platform tab will also refresh from cloud events when available. */ }
  }

  function stationTitle(station) { return isArabic() ? station.title : station.titleFr; }

  function createSummary() {
    const hero = document.querySelector('.gs-lab-hero');
    if (!hero) return;
    summary = document.createElement('section');
    summary.className = 'gs-lab-progress';
    summary.dataset.labProgress = '';
    const copy = document.createElement('div');
    copy.className = 'gs-lab-progress-copy';
    const kicker = document.createElement('span');
    kicker.className = 'gs-lab-kicker';
    kicker.dataset.labProgressKicker = '';
    const title = document.createElement('h2');
    title.dataset.labProgressTitle = '';
    const note = document.createElement('p');
    note.dataset.labAccountNote = '';
    copy.append(kicker, title, note);

    const meter = document.createElement('div');
    meter.className = 'gs-lab-progress-meter';
    const counts = document.createElement('div');
    counts.className = 'gs-lab-progress-counts';
    const count = document.createElement('strong');
    count.dataset.labProgressCount = '';
    const detail = document.createElement('span');
    detail.dataset.labProgressDetail = '';
    counts.append(count, detail);
    const bar = document.createElement('progress');
    bar.max = TOTAL;
    bar.value = 0;
    bar.dataset.labProgressBar = '';
    const status = document.createElement('p');
    status.className = 'gs-lab-progress-status';
    status.dataset.labProgressStatus = '';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    meter.append(counts, bar, status);

    const links = document.createElement('div');
    links.className = 'gs-lab-progress-links';
    const next = document.createElement('button');
    next.type = 'button';
    next.className = 'gs-lab-progress-link is-primary';
    next.dataset.labNextStation = '';
    const journey = document.createElement('a');
    journey.className = 'gs-lab-progress-link';
    journey.href = '/index.html?view=learning#student-space';
    journey.dataset.labJourneyLink = '';
    const guided = document.createElement('a');
    guided.className = 'gs-lab-progress-link';
    guided.href = '/index.html?view=labs#student-space';
    guided.dataset.labGuidedLink = '';
    links.append(next, journey, guided);

    summary.append(copy, meter, links);
    hero.insertAdjacentElement('afterend', summary);
  }

  function createStationNav() {
    if (!summary) return;
    nav = document.createElement('nav');
    nav.className = 'gs-lab-station-nav';
    nav.dataset.labStationNav = '';
    nav.setAttribute('aria-label', t('فهرس محطات المختبر', 'Index des stations du laboratoire'));
    const details = document.createElement('details');
    details.className = 'gs-lab-station-nav-details';
    const toggle = document.createElement('summary');
    toggle.className = 'gs-lab-station-nav-summary';
    toggle.dataset.labStationNavSummary = '';
    const list = document.createElement('ol');
    list.className = 'gs-lab-station-nav-list';
    catalog.stations.forEach((station, index) => {
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = '#' + station.id;
      link.dataset.labStationLink = station.id;
      const number = document.createElement('span');
      number.className = 'gs-lab-station-nav-number';
      number.textContent = String(index + 1).padStart(2, '0');
      const label = document.createElement('span');
      label.className = 'gs-lab-station-nav-title';
      const stateText = document.createElement('span');
      stateText.className = 'gs-lab-station-nav-state';
      stateText.dataset.labStationState = station.id;
      link.append(number, label, stateText);
      item.append(link);
      list.append(item);
      navLinks.set(station.id, { link, label, stateText });
    });
    details.append(toggle, list);
    nav.append(details);
    summary.insertAdjacentElement('afterend', nav);
  }

  function stationHeading(stationId) {
    const section = document.getElementById(stationId);
    if (!section) return null;
    return section.querySelector('.gs-lab-section-heading h2') || section.querySelector('h2, h3, h1') || section;
  }

  function goToStation(stationId) {
    if (!STATIONS[stationId]) return;
    const section = document.getElementById(stationId);
    if (!section) return;
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    section.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    const heading = stationHeading(stationId);
    if (heading) {
      if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
      heading.focus({ preventScroll: true });
    }
    if (nav && nav.querySelector('details')?.open && window.matchMedia && window.matchMedia('(max-width: 720px)').matches) {
      nav.querySelector('details').open = false;
    }
  }

  function nextStationChoice() {
    const resumed = catalog.stations.find(station => state.stations[station.id]?.exploredAt && !state.stations[station.id]?.completedAt);
    if (resumed) return { station: resumed, mode: 'resume' };
    const remaining = catalog.stations.find(station => !state.stations[station.id]?.completedAt);
    if (remaining) return { station: remaining, mode: 'next' };
    return { station: catalog.stations[0], mode: 'review' };
  }

  function createTools(section, station) {
    const heading = section.querySelector('.gs-lab-section-heading');
    if (!heading) return;
    const tools = document.createElement('div');
    tools.className = 'gs-lab-activity-tools';
    tools.dataset.labTools = station.id;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'gs-lab-complete';
    button.dataset.labComplete = station.id;
    const link = document.createElement('a');
    link.className = 'gs-lab-lesson-link';
    link.href = lessonHref(station);
    const stateText = document.createElement('span');
    stateText.className = 'gs-lab-activity-state';
    stateText.dataset.labState = station.id;
    tools.append(button, link, stateText);
    heading.insertAdjacentElement('afterend', tools);
    refs.set(station.id, { section, button, link, stateText });
  }

  function renderSummary() {
    if (!summary) return;
    const entries = Object.values(state.stations);
    const completed = entries.filter(entry => entry.completedAt).length;
    const explored = entries.filter(entry => entry.exploredAt || entry.completedAt).length;
    summary.querySelector('[data-lab-progress-kicker]').textContent = t('رحلتك في المختبر', 'Votre parcours au laboratoire');
    summary.querySelector('[data-lab-progress-title]').textContent = t('تابع محطاتك في المختبر', 'Suivez vos stations au laboratoire');
    let accountNote = activeUserId && client
      ? t('مرتبط بحسابك: يُحفظ التقدّم ويُزامن مع مسار التعلّم.', 'Associé à votre compte : la progression est enregistrée et synchronisée avec votre parcours.')
      : t('يُحفظ تقدّمك على هذا المتصفح فقط. سجّل الدخول من مساحتك لحفظه في حسابك.', 'Votre progression est enregistrée sur ce navigateur uniquement. Connectez-vous pour l’enregistrer dans votre compte.');
    if (activeUserId && state.pending.length) {
      accountNote += t(' · ' + state.pending.length + ' نشاط بانتظار المزامنة.', ' · ' + state.pending.length + ' activité(s) en attente de synchronisation.');
    }
    summary.querySelector('[data-lab-account-note]').textContent = accountNote;
    summary.querySelector('[data-lab-progress-count]').textContent = completed + ' / ' + TOTAL;
    summary.querySelector('[data-lab-progress-detail]').textContent = t('محطة منجزة', 'station(s) terminée(s)') + ' · ' + t('استكشفت ' + explored, explored + ' explorée(s)');
    const bar = summary.querySelector('[data-lab-progress-bar]');
    bar.value = completed;
    bar.setAttribute('aria-label', t('تقدّم محطات المختبر: ' + completed + ' من ' + TOTAL, 'Progression des stations : ' + completed + ' sur ' + TOTAL));
    summary.querySelector('[data-lab-progress-status]').textContent = statusMessage;
    const choice = nextStationChoice();
    const nextButton = summary.querySelector('[data-lab-next-station]');
    if (nextButton) {
      const title = stationTitle(choice.station);
      nextButton.dataset.labNextStation = choice.station.id;
      nextButton.textContent = choice.mode === 'review'
        ? t('مراجعة المحطات', 'Revoir les stations')
        : choice.mode === 'resume'
          ? t('أكمل المحطة', 'Reprendre la station')
          : t('المحطة التالية', 'Station suivante');
      nextButton.setAttribute('aria-label', choice.mode === 'review'
        ? t('مراجعة المحطات من البداية', 'Revoir les stations depuis le début')
        : choice.mode === 'resume'
          ? t('أكمل المحطة: ' + title, 'Reprendre la station : ' + title)
          : t('الانتقال إلى المحطة التالية: ' + title, 'Aller à la station suivante : ' + title));
      nextButton.title = title;
    }
    if (nav) {
      nav.setAttribute('aria-label', t('فهرس محطات المختبر', 'Index des stations du laboratoire'));
      const toggle = nav.querySelector('[data-lab-station-nav-summary]');
      if (toggle) toggle.textContent = t('فهرس المحطات (' + completed + ' / ' + TOTAL + ' منجزة)', 'Index des stations (' + completed + ' / ' + TOTAL + ' terminées)');
    }
    const journey = summary.querySelector('[data-lab-journey-link]');
    journey.textContent = t('فتح مسار التعلّم', 'Ouvrir mon parcours');
    const guided = summary.querySelector('[data-lab-guided-link]');
    guided.textContent = t('التجارب الموجّهة', 'Expériences guidées');
  }

  function renderStation(station) {
    const ref = refs.get(station.id);
    if (!ref) return;
    const entry = state.stations[station.id] || {};
    const complete = !!entry.completedAt;
    const explored = !!(entry.exploredAt || complete);
    const selected = busy.has(station.id);
    const pending = complete && !!activeUserId && entry.synced !== true;
    ref.section.classList.toggle('is-lab-completed', complete);
    ref.section.classList.toggle('is-lab-explored', explored);
    ref.button.disabled = complete || selected;
    ref.button.setAttribute('aria-pressed', String(complete));
    ref.button.textContent = complete
      ? t('✓ محطة منجزة', '✓ Station terminée')
      : selected
        ? t('جارٍ الحفظ…', 'Enregistrement…')
        : t('سجّل إنجاز المحطة', 'Marquer la station terminée');
    ref.button.setAttribute('aria-label', complete
      ? t('محطة منجزة: ' + stationTitle(station), 'Station terminée : ' + stationTitle(station))
      : t('تسجيل إنجاز محطة ' + stationTitle(station), 'Marquer la station terminée : ' + stationTitle(station)));
    ref.link.textContent = station.query
      ? t('دروس مرتبطة', 'Cours associés')
      : t('المسار الدراسي', 'Mon parcours');
    ref.link.setAttribute('aria-label', station.query
      ? t('فتح الدروس المرتبطة بمحطة ' + stationTitle(station), 'Ouvrir les cours associés à : ' + stationTitle(station))
      : t('فتح مسار التعلّم الدراسي', 'Ouvrir mon parcours d’apprentissage'));
    ref.stateText.textContent = complete
      ? (pending
        ? t('محفوظ على الجهاز؛ بانتظار المزامنة.', 'Enregistré sur l’appareil ; en attente de synchronisation.')
        : activeUserId
          ? t('تم حفظ الإنجاز في سجلّك.', 'Réussite enregistrée dans votre suivi.')
          : t('محفوظ على هذا الجهاز.', 'Enregistré sur cet appareil.'))
      : explored
        ? t('تمت الاستكشاف — يمكنك تسجيل الإنجاز.', 'Station explorée — vous pouvez marquer la réussite.')
        : t('جرّب المحطة ثم سجّل إنجازك.', 'Essayez la station puis marquez la réussite.');
    const navRef = navLinks.get(station.id);
    if (navRef) {
      navRef.link.classList.toggle('is-lab-completed', complete);
      navRef.link.classList.toggle('is-lab-explored', explored && !complete);
      navRef.label.textContent = stationTitle(station);
      navRef.label.setAttribute('aria-label', t('الانتقال إلى محطة ' + stationTitle(station), 'Aller à la station : ' + stationTitle(station)));
      navRef.stateText.textContent = complete
        ? t('منجزة', 'Terminée')
        : explored
          ? t('مستكشفة', 'Explorée')
          : t('غير مستكشفة', 'À découvrir');
    }
  }

  function renderAll() {
    catalog.stations.forEach(station => renderStation(station));
    renderSummary();
  }

  function markExplored(stationId) {
    if (!STATIONS[stationId]) return;
    const entry = state.stations[stationId];
    if (entry?.exploredAt) return;
    state.stations[stationId] = { ...(entry || {}), exploredAt: new Date().toISOString() };
    save();
    renderStation(STATIONS[stationId]);
    renderSummary();
  }

  function mergeCloudEvents(rows) {
    if (!Array.isArray(rows)) return;
    let changed = false;
    rows.forEach(row => {
      if (!row || row.event_kind !== 'lab' || typeof row.resource_key !== 'string' || !row.resource_key.startsWith('laboratory:')) return;
      const stationId = row.resource_key.slice('laboratory:'.length);
      if (!STATIONS[stationId]) return;
      const occurred = Date.parse(row.occurred_at);
      if (!Number.isFinite(occurred)) return;
      const iso = new Date(occurred).toISOString();
      const entry = { ...(state.stations[stationId] || {}) };
      if (!entry.completedAt || occurred < Date.parse(entry.completedAt)) entry.completedAt = iso;
      if (!entry.exploredAt || occurred < Date.parse(entry.exploredAt)) entry.exploredAt = iso;
      if (!entry.eventId && typeof row.id === 'string' && UUID.test(row.id)) entry.eventId = row.id;
      entry.attempts = Math.max(1, Number(entry.attempts) || 1);
      if (!state.pending.some(item => item.resource_key === 'laboratory:' + stationId)) entry.synced = true;
      state.stations[stationId] = entry;
      changed = true;
    });
    if (changed) {
      save();
      renderAll();
    }
  }

  function timed(request) {
    let timer;
    return Promise.race([
      Promise.resolve(request),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), 12000); })
    ]).finally(() => clearTimeout(timer));
  }

  async function flushPending() {
    if (!client || !activeUserId || !state.pending.length) return false;
    if (flushPromise) return flushPromise;
    const uid = activeUserId, version = switchVersion;
    flushPromise = (async () => {
      let ok = true, syncedAny = false;
      try {
        const auth = await timed(client.auth.getUser());
        if (auth?.error || !auth?.data?.user || auth.data.user.id !== uid) throw new Error('session');
        while (version === switchVersion && activeUserId === uid && state.pending.length) {
          const batch = state.pending.filter(item => item.student_id === uid).slice(0, 50);
          if (!batch.length) break;
          const response = await timed(client.from('student_learning_events').upsert(batch, { onConflict: 'id', ignoreDuplicates: true }));
          if (response?.error) throw response.error;
          if (version !== switchVersion || activeUserId !== uid) return false;
          const ids = new Set(batch.map(item => item.id));
          state.pending = state.pending.filter(item => !ids.has(item.id));
          batch.forEach(event => {
            const stationId = event.resource_key.slice('laboratory:'.length);
            const entry = state.stations[stationId];
            if (entry && entry.eventId === event.id) {
              entry.synced = true;
              syncedAny = true;
              notifyPlatform(uid, event);
            }
          });
          save();
        }
      } catch (_) {
        ok = false;
      } finally {
        flushPromise = null;
      }
      if (version !== switchVersion || activeUserId !== uid) return ok;
      if (!ok) {
        statusMessage = t('حُفظ الإنجاز على هذا الجهاز، وستتم المزامنة عند توفر الاتصال.', 'Enregistré sur cet appareil ; synchronisation dès le retour de la connexion.');
      } else if (syncedAny) {
        statusMessage = t('تم حفظ إنجاز المحطة في حسابك وسجلّ تعلّمك.', 'Station enregistrée dans votre compte et votre parcours.');
      }
      renderAll();
      return ok;
    })();
    return flushPromise;
  }

  function uuid() {
    if (window.crypto?.randomUUID) return window.crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, char => {
      const value = Math.random() * 16 | 0;
      return (char === 'x' ? value : (value & 3 | 8)).toString(16);
    });
  }

  async function completeStation(stationId) {
    if (!STATIONS[stationId] || busy.has(stationId)) return;
    const existing = state.stations[stationId];
    if (existing?.completedAt) return;
    const now = new Date().toISOString();
    const entry = {
      ...(existing || {}),
      exploredAt: existing?.exploredAt || now,
      completedAt: now,
      attempts: (Number(existing?.attempts) || 0) + 1
    };
    let event = null;
    if (activeUserId) {
      event = {
        id: uuid(),
        student_id: activeUserId,
        event_kind: 'lab',
        resource_key: 'laboratory:' + stationId,
        payload: { station: stationId, source: 'laboratory', kind: 'station-completion' },
        occurred_at: now
      };
      entry.eventId = event.id;
      entry.synced = false;
      state.pending = state.pending.filter(item => item.resource_key !== 'laboratory:' + stationId).concat(event).slice(-100);
    }
    state.stations[stationId] = entry;
    const savedLocal = save();
    if (event) notifyPlatform(activeUserId, event);
    if (!activeUserId || !client) {
      statusMessage = savedLocal
        ? t('سُجّل إنجاز المحطة على هذا الجهاز.', 'Station marquée sur cet appareil.')
        : t('تعذر الحفظ الدائم في المتصفح؛ التقدّم معروض مؤقتًا في هذه الصفحة.', 'Enregistrement durable impossible dans le navigateur ; progression temporaire sur cette page.');
      renderAll();
      return;
    }
    busy.add(stationId);
    statusMessage = savedLocal
      ? t('حُفظ الإنجاز محليًا؛ جارٍ حفظه في حسابك…', 'Enregistré localement ; sauvegarde dans votre compte…')
      : t('تعذر الحفظ المحلي؛ جارٍ إرسال الإنجاز إلى حسابك…', 'Enregistrement local impossible ; envoi vers votre compte…');
    renderAll();
    try {
      await flushPending();
      if (!savedLocal) {
        statusMessage = t('أُرسل الإنجاز إلى حسابك، لكن تعذر الحفظ الدائم في المتصفح.', 'Réussite envoyée à votre compte, mais l’enregistrement durable dans le navigateur a échoué.');
      }
    } finally {
      busy.delete(stationId);
      renderAll();
    }
  }

  async function hydrateAccount(uid, version) {
    if (!client) return;
    try {
      const response = await timed(
        client.from('student_learning_events')
          .select('id,student_id,event_kind,resource_key,payload,occurred_at')
          .eq('student_id', uid)
          .eq('event_kind', 'lab')
          .order('occurred_at', { ascending: false })
          .limit(300)
      );
      if (response?.error) throw response.error;
      if (version !== switchVersion || activeUserId !== uid) return;
      mergeCloudEvents(response.data || []);
    } catch (_) { /* Local progress remains available while the cloud is unreachable. */ }
    if (version === switchVersion && activeUserId === uid) await flushPending();
  }

  function selectUser(uid) {
    switchVersion++;
    activeUserId = typeof uid === 'string' && uid ? uid : null;
    activeScope = activeUserId || 'guest';
    state = loadState(activeScope);
    statusMessage = '';
    busy = new Set();
    renderAll();
    if (activeUserId) void hydrateAccount(activeUserId, switchVersion);
  }

  async function initAuth() {
    if (client?.auth?.getSession) {
      try {
        const response = await timed(client.auth.getSession());
        const uid = response?.data?.session?.user?.id;
        selectUser(typeof uid === 'string' ? uid : null);
      } catch (_) {
        selectUser(null);
      }
    } else {
      selectUser(null);
    }
    if (client?.auth?.onAuthStateChange) {
      try {
        client.auth.onAuthStateChange((event, session) => {
          const uid = session?.user?.id || null;
          if (event === 'SIGNED_OUT' || !uid) {
            if (activeUserId) selectUser(null);
          } else if (typeof uid === 'string' && uid !== activeUserId) {
            selectUser(uid);
          }
        });
      } catch (_) { /* Auth subscriptions are optional; local progress still works. */ }
    }
  }

  function setup() {
    createSummary();
    createStationNav();
    catalog.stations.forEach(station => {
      const section = document.getElementById(station.id);
      if (section) createTools(section, station);
    });
    catalog.stations.forEach(station => renderStation(station));
    renderSummary();
    selectUser(null);
  }

  function onDocumentClick(event) {
    const target = event.target;
    if (!target || typeof target.closest !== 'function') return;
    const nextButton = target.closest('[data-lab-next-station]');
    if (nextButton) {
      event.preventDefault();
      goToStation(nextButton.dataset.labNextStation);
      return;
    }
    const stationLink = target.closest('[data-lab-station-link]');
    if (stationLink) {
      event.preventDefault();
      goToStation(stationLink.dataset.labStationLink);
      return;
    }
    const completeButton = target.closest('[data-lab-complete]');
    if (completeButton) {
      event.preventDefault();
      void completeStation(completeButton.dataset.labComplete);
      return;
    }
    if (target.closest('.gs-lab-activity-tools, .gs-lab-progress')) return;
    const section = target.closest('.gs-lab-section[id]');
    if (section && STATIONS[section.id]) markExplored(section.id);
  }

  function onInteract(event) {
    const target = event.target;
    if (!target || typeof target.closest !== 'function') return;
    if (target.closest('.gs-lab-activity-tools, .gs-lab-progress')) return;
    const section = target.closest('.gs-lab-section[id]');
    if (section && STATIONS[section.id]) markExplored(section.id);
  }

  setup();
  document.addEventListener('click', onDocumentClick);
  document.addEventListener('input', onInteract);
  document.addEventListener('change', onInteract);
  document.addEventListener('gosvt:languagechange', renderAll);
  document.addEventListener('click', event => {
    if (event.target?.closest?.('#lab-language')) setTimeout(renderAll, 0);
  });
  window.addEventListener('online', () => { if (activeUserId && client) void flushPending(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && activeUserId && client && state.pending.length) void flushPending();
  });
  void initAuth();
})();
