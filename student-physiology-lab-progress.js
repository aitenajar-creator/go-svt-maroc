/* Local-first progress for the standalone physiology lab. Signed-in students sync quiz and journey completion through the existing self-owned learning-events contract. */
(function () {
  'use strict';
  const STORAGE_PREFIX = 'gosvt-physiology-v1:';
  const NOTICE_KEY = 'gosvt-laboratory-notice';
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const SYSTEMS = Object.freeze({ digestive: 5, respiratory: 4 });
  const MAX_PENDING = 50;

  function notifyPlatform(uid, event) {
    if (!uid || !event) return;
    try {
      localStorage.setItem(NOTICE_KEY, JSON.stringify({
        studentId: uid,
        lab: 'physiology',
        system: event.payload?.system || '',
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
    } catch (_) { /* The student space can still hydrate this event from the account later. */ }
  }

  function clampInt(value, min, max, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n)));
  }
  function validDate(value) { return typeof value === 'string' && Number.isFinite(Date.parse(value)); }
  function safeLanguage(value) { return value === 'fr' ? 'fr' : 'ar'; }
  function uuid() {
    if (window.crypto?.randomUUID) return window.crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, char => {
      const value = Math.random() * 16 | 0;
      return (char === 'x' ? value : (value & 3 | 8)).toString(16);
    });
  }

  function blankEntry() { return { stage: 0, visited: [], journeyCompleted: false, bestScore: 0, attempts: 0 }; }
  function blankState() { return { version: 1, language: 'ar', lastSystem: 'digestive', systems: {}, pending: [] }; }

  function cleanPayload(payload, system) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
    if (payload.source !== 'physiology-lab') return null;
    const stagesVisited = clampInt(payload.stagesVisited, 0, SYSTEMS[system], 0);
    if (payload.kind === 'journey-complete') {
      return { system, source: 'physiology-lab', kind: 'journey-complete', stagesVisited, language: safeLanguage(payload.language) };
    }
    if (payload.kind === 'quiz-complete') {
      const total = clampInt(payload.total, 1, 20, 3);
      return {
        system,
        source: 'physiology-lab',
        kind: 'quiz-complete',
        score: clampInt(payload.score, 0, total, 0),
        total,
        stagesVisited,
        language: safeLanguage(payload.language)
      };
    }
    return null;
  }

  function cleanPending(row, uid) {
    if (!uid || !row || typeof row !== 'object') return null;
    if (row.student_id !== uid || row.event_kind !== 'lab') return null;
    if (typeof row.id !== 'string' || !UUID.test(row.id)) return null;
    if (typeof row.resource_key !== 'string' || !row.resource_key.startsWith('physiology:')) return null;
    const system = row.resource_key.slice('physiology:'.length);
    if (!Object.prototype.hasOwnProperty.call(SYSTEMS, system)) return null;
    const payload = cleanPayload(row.payload, system);
    if (!payload) return null;
    return {
      id: row.id,
      student_id: uid,
      event_kind: 'lab',
      resource_key: row.resource_key,
      payload,
      occurred_at: validDate(row.occurred_at) ? row.occurred_at : new Date().toISOString()
    };
  }

  function cleanState(raw, uid) {
    const next = blankState();
    if (!raw || typeof raw !== 'object') return next;
    next.language = safeLanguage(raw.language);
    if (Object.prototype.hasOwnProperty.call(SYSTEMS, raw.lastSystem)) next.lastSystem = raw.lastSystem;
    const stored = raw.systems && typeof raw.systems === 'object' ? raw.systems : {};
    Object.keys(SYSTEMS).forEach(system => {
      const value = stored[system];
      if (!value || typeof value !== 'object') return;
      const total = SYSTEMS[system];
      const entry = blankEntry();
      entry.stage = clampInt(value.stage, 0, total - 1, 0);
      if (Array.isArray(value.visited)) entry.visited = Array.from({ length: total }, (_, i) => value.visited[i] === true);
      entry.journeyCompleted = value.journeyCompleted === true;
      if (entry.journeyCompleted) entry.visited = Array.from({ length: total }, () => true);
      entry.bestScore = clampInt(value.bestScore, 0, 20, 0);
      entry.attempts = clampInt(value.attempts, 0, 9999, 0);
      next.systems[system] = entry;
    });
    if (uid && Array.isArray(raw.pending)) {
      next.pending = raw.pending.map(row => cleanPending(row, uid)).filter(Boolean).slice(-MAX_PENDING);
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

  function hasProgress(state) {
    return Object.values(state?.systems || {}).some(entry => entry && (
      entry.journeyCompleted ||
      Number(entry.attempts) > 0 ||
      (Array.isArray(entry.visited) && entry.visited.some(Boolean))
    ));
  }

  function makeEvent(uid, system, payload) {
    if (!uid || !Object.prototype.hasOwnProperty.call(SYSTEMS, system)) return null;
    const clean = cleanPayload({ ...payload, source: 'physiology-lab', system }, system);
    if (!clean) return null;
    const row = {
      id: uuid(),
      student_id: uid,
      event_kind: 'lab',
      resource_key: 'physiology:' + system,
      payload: clean,
      occurred_at: new Date().toISOString()
    };
    return cleanPending(row, uid);
  }

  function create(options = {}) {
    const onChange = typeof options.onChange === 'function' ? options.onChange : () => {};
    let client = null;
    let activeUserId = null;
    let activeScope = 'guest';
    let state = loadState('guest');
    let status = 'local';
    let localSaved = true;
    let switchVersion = 0;
    let syncPromise = null;
    let started = false;

    function emit(reason) {
      onChange({
        state,
        scope: activeScope,
        userId: activeUserId,
        status,
        pendingCount: state.pending.length,
        hasProgress: hasProgress(state),
        localSaved,
        reason: reason || 'update'
      });
    }

    function save() {
      try {
        localStorage.setItem(STORAGE_PREFIX + activeScope, JSON.stringify(state));
        localSaved = true;
        return true;
      } catch (_) {
        localSaved = false;
        return false;
      }
    }

    function entryFor(system) {
      if (!Object.prototype.hasOwnProperty.call(SYSTEMS, system)) return null;
      if (!state.systems[system]) state.systems[system] = blankEntry();
      return state.systems[system];
    }

    function queueEvent(system, payload) {
      if (!activeUserId) return null;
      const event = makeEvent(activeUserId, system, payload);
      if (!event) return null;
      if (event.payload.kind === 'journey-complete') {
        state.pending = state.pending.filter(item => !(item.resource_key === event.resource_key && item.payload.kind === 'journey-complete'));
      }
      state.pending = state.pending.concat(event).slice(-MAX_PENDING);
      return event;
    }

    function timed(request) {
      let timer;
      return Promise.race([
        Promise.resolve(request),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), 12000); })
      ]).finally(() => clearTimeout(timer));
    }

    async function refreshSessionUser() {
      if (!client?.auth?.getUser) return null;
      const response = await timed(client.auth.getUser());
      if (response?.error) throw response.error;
      return response?.data?.user?.id || null;
    }

    async function flushPending(version) {
      if (!client || !activeUserId || !state.pending.length) return true;
      if (syncPromise) return syncPromise;
      const uid = activeUserId;
      status = 'saving';
      emit('status');
      syncPromise = (async () => {
        let ok = true;
        try {
          const sessionUid = await refreshSessionUser();
          if (sessionUid !== uid) throw new Error('session');
          while (version === switchVersion && activeUserId === uid && state.pending.length) {
            const batch = state.pending.filter(item => item.student_id === uid).slice(0, 50);
            if (!batch.length) break;
            const response = await timed(client.from('student_learning_events').upsert(batch, { onConflict: 'id', ignoreDuplicates: true }));
            if (response?.error) throw response.error;
            if (version !== switchVersion || activeUserId !== uid) return false;
            const ids = new Set(batch.map(item => item.id));
            state.pending = state.pending.filter(item => !ids.has(item.id));
            save();
          }
        } catch (_) {
          ok = false;
        } finally {
          syncPromise = null;
        }
        if (version !== switchVersion || activeUserId !== uid) return ok;
        status = ok ? (state.pending.length ? 'pending' : 'synced') : 'pending';
        emit('sync');
        return ok;
      })();
      return syncPromise;
    }

    function mergeCloudEvents(rows) {
      if (!Array.isArray(rows)) return false;
      let changed = false;
      rows.forEach(row => {
        if (!row || row.event_kind !== 'lab' || typeof row.resource_key !== 'string' || !row.resource_key.startsWith('physiology:')) return;
        const system = row.resource_key.slice('physiology:'.length);
        if (!Object.prototype.hasOwnProperty.call(SYSTEMS, system)) return;
        if (!validDate(row.occurred_at)) return;
        const payload = cleanPayload(row.payload, system);
        if (!payload) return;
        const entry = entryFor(system);
        const total = SYSTEMS[system];
        if (payload.kind === 'journey-complete') {
          if (!entry.journeyCompleted) changed = true;
          entry.journeyCompleted = true;
          entry.visited = Array.from({ length: total }, () => true);
        } else if (payload.kind === 'quiz-complete') {
          const best = Math.max(entry.bestScore, payload.score);
          const attempts = Math.max(entry.attempts, 1);
          if (best !== entry.bestScore || attempts !== entry.attempts) changed = true;
          entry.bestScore = best;
          entry.attempts = attempts;
          if (payload.stagesVisited >= total) {
            if (!entry.journeyCompleted) changed = true;
            entry.journeyCompleted = true;
            entry.visited = Array.from({ length: total }, () => true);
          }
        }
      });
      return changed;
    }

    async function hydrateAccount(uid, version) {
      if (!client) return;
      try {
        const response = await timed(
          client.from('student_learning_events')
            .select('id,student_id,event_kind,resource_key,payload,occurred_at')
            .eq('student_id', uid)
            .eq('event_kind', 'lab')
            .in('resource_key', ['physiology:digestive', 'physiology:respiratory'])
            .order('occurred_at', { ascending: false })
            .limit(100)
        );
        if (response?.error) throw response.error;
        if (version !== switchVersion || activeUserId !== uid) return;
        const changed = mergeCloudEvents(response.data || []);
        if (changed) {
          save();
          status = state.pending.length ? 'pending' : 'synced';
          emit('hydrate');
        }
      } catch (_) { /* Local progress remains available while the cloud is unreachable. */ }
      if (version === switchVersion && activeUserId === uid) await flushPending(version);
    }

    function selectScope(uid, reason) {
      switchVersion++;
      activeUserId = typeof uid === 'string' && uid ? uid : null;
      activeScope = activeUserId || 'guest';
      state = loadState(activeScope);
      localSaved = true;
      status = activeUserId ? (state.pending.length ? 'pending' : 'synced') : 'local';
      emit(reason || 'scope');
      if (activeUserId) void hydrateAccount(activeUserId, switchVersion);
    }

    async function initAuth() {
      client = options.getClient ? options.getClient() : (window.supabaseClient || null);
      if (client?.auth?.getSession) {
        try {
          const response = await timed(client.auth.getSession());
          const uid = response?.data?.session?.user?.id;
          if (typeof uid === 'string' && uid && uid !== activeUserId) selectScope(uid, 'scope');
        } catch (_) { /* Stay in guest mode. */ }
      }
      if (client?.auth?.onAuthStateChange) {
        try {
          client.auth.onAuthStateChange((event, session) => {
            const uid = session?.user?.id || null;
            if (event === 'SIGNED_OUT' || !uid) {
              if (activeUserId) selectScope(null, 'scope');
            } else if (typeof uid === 'string' && uid !== activeUserId) {
              selectScope(uid, 'scope');
            }
          });
        } catch (_) { /* Auth subscriptions are optional. */ }
      }
    }

    function start() {
      if (started) return;
      started = true;
      emit('init');
      if (window.supabaseClient) void initAuth();
      else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { void initAuth(); }, { once: true });
      else void initAuth();
    }

    function visit(system, stageIndex) {
      const entry = entryFor(system);
      if (!entry) return state;
      const total = SYSTEMS[system];
      const index = clampInt(stageIndex, 0, total - 1, 0);
      const wasVisited = entry.visited[index] === true;
      const previousStage = entry.stage;
      const previousSystem = state.lastSystem;
      entry.stage = index;
      if (!Array.isArray(entry.visited) || entry.visited.length !== total) entry.visited = Array.from({ length: total }, (_, i) => entry.visited?.[i] === true);
      entry.visited[index] = true;
      state.lastSystem = system;
      const completeNow = entry.visited.every(Boolean);
      if (completeNow && !entry.journeyCompleted) {
        entry.journeyCompleted = true;
        const event = activeUserId ? queueEvent(system, { kind: 'journey-complete', stagesVisited: total, language: state.language }) : null;
        if (event) notifyPlatform(activeUserId, event);
      }
      if (!wasVisited || previousStage !== index || previousSystem !== system) {
        save();
        if (activeUserId && entry.journeyCompleted && entry.visited.every(Boolean)) {
          if (state.pending.length) { status = 'pending'; void flushPending(switchVersion); }
        }
        if (!localSaved) status = activeUserId ? 'pending' : 'error';
        emit('progress');
      }
      return state;
    }

    function saveQuiz(system, score, total, stagesVisited, language) {
      const entry = entryFor(system);
      if (!entry) return false;
      const size = clampInt(total, 1, 20, 3);
      const value = clampInt(score, 0, size, 0);
      entry.bestScore = Math.max(entry.bestScore, value);
      entry.attempts = Math.min(9999, entry.attempts + 1);
      state.language = safeLanguage(language);
      const completeAll = clampInt(stagesVisited, 0, SYSTEMS[system], 0) >= SYSTEMS[system];
      if (completeAll && !entry.journeyCompleted) {
        entry.journeyCompleted = true;
        entry.visited = Array.from({ length: SYSTEMS[system] }, () => true);
      }
      const event = activeUserId ? queueEvent(system, {
        kind: 'quiz-complete',
        score: value,
        total: size,
        stagesVisited: entry.visited?.filter(Boolean)?.length || clampInt(stagesVisited, 0, SYSTEMS[system], 0),
        language: state.language
      }) : null;
      if (event) notifyPlatform(activeUserId, event);
      save();
      if (activeUserId) {
        status = 'pending';
        emit('progress');
        void flushPending(switchVersion);
      } else {
        status = localSaved ? 'local' : 'error';
        emit('progress');
      }
      return localSaved;
    }

    function setLanguage(language) {
      state.language = safeLanguage(language);
      save();
    }

    function setSystem(system, stageIndex) {
      if (!Object.prototype.hasOwnProperty.call(SYSTEMS, system)) return;
      state.lastSystem = system;
      const entry = entryFor(system);
      entry.stage = clampInt(stageIndex, 0, SYSTEMS[system] - 1, 0);
      save();
    }

    return {
      start,
      visit,
      saveQuiz,
      setLanguage,
      setSystem,
      flush: () => flushPending(switchVersion),
      getState: () => state,
      getInfo: () => ({
        state,
        scope: activeScope,
        userId: activeUserId,
        status,
        pendingCount: state.pending.length,
        hasProgress: hasProgress(state),
        localSaved
      })
    };
  }

  window.GoSVTPhysiologyProgress = Object.freeze({
    SYSTEMS,
    STORAGE_PREFIX,
    cleanState,
    hasProgress,
    create
  });
})();
