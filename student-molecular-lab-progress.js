/* Local-first exploration progress for the standalone cell and genetics lab. Signed-in students sync model completion through the existing self-owned learning-events contract. */
(function () {
  'use strict';
  const STORAGE_PREFIX = 'gosvt-molecular-v1:';
  const NOTICE_KEY = 'gosvt-laboratory-notice';
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const MODELS = Object.freeze({ plant: 6, animal: 5, dna: 3 });
  const MAX_PENDING = 50;

  function notifyPlatform(uid, event) {
    if (!uid || !event) return;
    try {
      localStorage.setItem(NOTICE_KEY, JSON.stringify({
        studentId: uid,
        lab: 'molecular',
        model: event.payload?.model || '',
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

  function blankEntry(total) { return { part: 0, visited: Array.from({ length: total }, () => false), completed: false }; }
  function blankState() { return { version: 1, language: 'ar', model: 'plant', models: {}, pending: [] }; }

  function cleanPayload(payload, model) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
    if (payload.source !== 'molecular-lab' || payload.kind !== 'model-complete') return null;
    const total = MODELS[model];
    return {
      model,
      source: 'molecular-lab',
      kind: 'model-complete',
      partsExplored: clampInt(payload.partsExplored, 0, total, 0),
      totalParts: clampInt(payload.totalParts, 1, 20, total),
      language: safeLanguage(payload.language)
    };
  }

  function cleanPending(row, uid) {
    if (!uid || !row || typeof row !== 'object') return null;
    if (row.student_id !== uid || row.event_kind !== 'lab') return null;
    if (typeof row.id !== 'string' || !UUID.test(row.id)) return null;
    if (typeof row.resource_key !== 'string' || !row.resource_key.startsWith('molecular:')) return null;
    const model = row.resource_key.slice('molecular:'.length);
    if (!Object.prototype.hasOwnProperty.call(MODELS, model)) return null;
    const payload = cleanPayload(row.payload, model);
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
    if (Object.prototype.hasOwnProperty.call(MODELS, raw.model)) next.model = raw.model;
    const stored = raw.models && typeof raw.models === 'object' ? raw.models : {};
    Object.keys(MODELS).forEach(model => {
      const value = stored[model];
      if (!value || typeof value !== 'object') return;
      const total = MODELS[model];
      const entry = blankEntry(total);
      entry.part = clampInt(value.part, 0, total - 1, 0);
      if (Array.isArray(value.visited)) entry.visited = Array.from({ length: total }, (_, i) => value.visited[i] === true);
      entry.completed = value.completed === true;
      if (entry.completed) entry.visited = Array.from({ length: total }, () => true);
      next.models[model] = entry;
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
    return Object.values(state?.models || {}).some(entry => entry && (
      entry.completed || (Array.isArray(entry.visited) && entry.visited.some(Boolean))
    ));
  }

  function makeEvent(uid, model, payload) {
    if (!uid || !Object.prototype.hasOwnProperty.call(MODELS, model)) return null;
    const clean = cleanPayload({ ...payload, source: 'molecular-lab', model }, model);
    if (!clean) return null;
    return cleanPending({
      id: uuid(),
      student_id: uid,
      event_kind: 'lab',
      resource_key: 'molecular:' + model,
      payload: clean,
      occurred_at: new Date().toISOString()
    }, uid);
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

    function entryFor(model) {
      if (!Object.prototype.hasOwnProperty.call(MODELS, model)) return null;
      if (!state.models[model]) state.models[model] = blankEntry(MODELS[model]);
      return state.models[model];
    }

    function queueEvent(model, payload) {
      if (!activeUserId) return null;
      const event = makeEvent(activeUserId, model, payload);
      if (!event) return null;
      state.pending = state.pending.filter(item => !(item.resource_key === event.resource_key && item.payload.kind === event.payload.kind));
      state.pending = state.pending.concat(event).slice(-MAX_PENDING);
      notifyPlatform(activeUserId, event);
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
        if (!row || row.event_kind !== 'lab' || typeof row.resource_key !== 'string' || !row.resource_key.startsWith('molecular:')) return;
        const model = row.resource_key.slice('molecular:'.length);
        if (!Object.prototype.hasOwnProperty.call(MODELS, model)) return;
        if (!validDate(row.occurred_at)) return;
        const payload = cleanPayload(row.payload, model);
        if (!payload) return;
        const entry = entryFor(model);
        const total = MODELS[model];
        const parts = Math.min(total, payload.partsExplored);
        if (parts >= total && !entry.completed) {
          entry.completed = true;
          entry.visited = Array.from({ length: total }, () => true);
          changed = true;
        } else if (parts > 0) {
          for (let i = 0; i < parts; i += 1) {
            if (!entry.visited[i]) { entry.visited[i] = true; changed = true; }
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
            .in('resource_key', ['molecular:plant', 'molecular:animal', 'molecular:dna'])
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

    function visitPart(model, partIndex) {
      const entry = entryFor(model);
      if (!entry) return state;
      const total = MODELS[model];
      const index = clampInt(partIndex, 0, total - 1, 0);
      const wasVisited = entry.visited[index] === true;
      const previousPart = entry.part;
      const previousModel = state.model;
      entry.part = index;
      if (!Array.isArray(entry.visited) || entry.visited.length !== total) entry.visited = Array.from({ length: total }, (_, i) => entry.visited?.[i] === true);
      entry.visited[index] = true;
      state.model = model;
      let queued = false;
      if (entry.visited.every(Boolean) && !entry.completed) {
        entry.completed = true;
        if (activeUserId) {
          queueEvent(model, { kind: 'model-complete', partsExplored: total, totalParts: total, language: state.language });
          queued = true;
        }
      }
      if (!wasVisited || previousPart !== index || previousModel !== model) {
        save();
        if (queued && state.pending.length) { status = 'pending'; void flushPending(switchVersion); }
        if (!localSaved) status = activeUserId ? 'pending' : 'error';
        emit('progress');
      }
      return state;
    }

    function setLanguage(language) {
      state.language = safeLanguage(language);
      save();
    }

    return {
      start,
      visitPart,
      setLanguage,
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

  window.GoSVTMolecularProgress = Object.freeze({
    MODELS,
    STORAGE_PREFIX,
    cleanState,
    hasProgress,
    create
  });
})();
