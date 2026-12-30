'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const D = require('../student-platform-domain.js');

function gate() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
const flush = async () => { for (let i = 0; i < 8; i += 1) await new Promise(setImmediate); };

test('platform startup overlaps identity verification, catalog fetch and account data requests', async () => {
  const profile = D.profile({ id: 'concurrency-student', role: 'student', study_level: '2BAC', study_track: '2BACSVT' });
  const catalogGate = gate();
  const identityGate = gate();
  const resourcesGate = gate();
  const touched = [];
  let authCalls = 0;
  const rows = {
    learning_resources: [],
    learning_assessments: [],
    private_student_lessons: [],
    site_content_items: [],
    student_favorites: [],
    learning_attempts: [{ id: 'attempt-1', student_id: profile.id, assessment_id: 'assessment-1', title_snapshot: 'Test', started_at: '2026-12-20T10:00:00.000Z', submitted_at: '2026-12-20T10:10:00.000Z', score: 3, max_score: 4 }],
    student_learning_events: [{ id: '40000000-0000-4000-8000-000000000001', student_id: profile.id, event_kind: 'lab', resource_key: 'laboratory:microscope-lab', payload: { station: 'microscope-lab', source: 'laboratory', kind: 'station-completion' }, occurred_at: '2026-12-20T10:00:00.000Z' }]
  };
  function tableQuery(table) {
    const filters = [];
    let bounds = null;
    const builder = {
      select: () => builder,
      order: () => builder,
      limit: () => builder,
      in: () => builder,
      is: () => builder,
      not: () => builder,
      eq: (key, value) => { filters.push(row => row[key] === value); return builder; },
      gte: (key, value) => { filters.push(row => String(row[key]) >= String(value)); return builder; },
      range: (start, end) => { bounds = [start, end]; return builder; },
      then: (resolve, reject) => {
        const wait = table === 'learning_resources' ? resourcesGate.promise : Promise.resolve();
        return wait.then(() => {
          let list = (rows[table] || []).filter(row => filters.every(fn => fn(row)));
          if (bounds) list = list.slice(bounds[0], bounds[1] + 1);
          return { data: list, count: list.length, error: null };
        }).then(resolve, reject);
      }
    };
    return builder;
  }
  const client = {
    auth: {
      getUser: () => {
        authCalls += 1;
        return identityGate.promise.then(() => ({ data: { user: { id: profile.id } }, error: null }));
      },
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } })
    },
    from: table => {
      touched.push(table);
      return tableQuery(table);
    }
  };
  const data = new Map();
  const context = {
    GoSVTPlatformDomain: D,
    supabaseClient: client,
    StudentAccount: { getUser: () => ({ id: profile.id }) },
    GoSVTPlatformPreview: false,
    location: { origin: 'https://gosvtmaroc.test' },
    URL, URLSearchParams, Promise, Date, Map, Set, setTimeout, clearTimeout,
    CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options?.detail; } },
    document: { dispatchEvent() {} },
    localStorage: { getItem: key => data.get(key) || null, setItem: (key, value) => data.set(key, String(value)) },
    fetch: () => catalogGate.promise.then(() => ({ ok: true, json: async () => ({ resources: [] }) })),
    console
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'student-platform-store.js'), 'utf8'), context);
  const store = context.GoSVTPlatformStore.create(profile);
  const loading = store.load();
  await flush();

  assert.equal(authCalls, 1, 'identity verification starts while the catalog fetch is still pending');
  assert.deepEqual(touched, [], 'account tables wait for both catalog and identity');

  catalogGate.resolve();
  await flush();
  assert.deepEqual(touched, [], 'account tables still wait for identity verification');

  identityGate.resolve();
  await flush();
  assert.ok(touched.includes('learning_resources'));
  assert.ok(touched.includes('student_learning_events'), 'lab events start before the main resource queries finish');
  assert.ok(touched.includes('learning_attempts'), 'attempt history starts before the main resource queries finish');
  assert.equal(store.state.loading, true);

  resourcesGate.resolve();
  await loading;
  assert.equal(store.state.loading, false);
  assert.equal(store.state.cloud, 'ready');
  assert.equal(store.state.errors.length, 0);
  assert.ok(store.state.events.some(event => event.resource_key === 'laboratory:microscope-lab'));
  assert.equal(store.state.history.length, 1);
  store.dispose();
});

test('cached catalog fallback still restores account events and history when refresh fails', async () => {
  const profile = D.profile({ id: 'fallback-student', role: 'student', study_level: '2BAC', study_track: '2BACSVT' });
  const cached = [{ id: 'cached-course', path: '/cours/cached.pdf', type: 'cours', language: 'arabe', level: '2BAC', tracks: ['2BACSVT'], title: 'درس مخزن', scope: 'track' }];
  const data = new Map([['gosvt-platform-catalog-v1', JSON.stringify({ savedAt: Date.now(), resources: cached })]]);
  const rows = {
    learning_resources: [],
    learning_assessments: [],
    private_student_lessons: [],
    site_content_items: [],
    student_favorites: [],
    learning_attempts: [{ id: 'attempt-2', student_id: profile.id, assessment_id: 'assessment-2', title_snapshot: 'اختبار', started_at: '2026-12-20T10:00:00.000Z', submitted_at: '2026-12-20T10:10:00.000Z', score: 4, max_score: 4 }],
    student_learning_events: [{ id: '60000000-0000-4000-8000-000000000001', student_id: profile.id, event_kind: 'lab', resource_key: 'lab:genetics', payload: { parameters: { mother: 'Aa', father: 'Aa' }, model: 'illustrative-v1' }, occurred_at: '2026-12-20T10:00:00.000Z' }]
  };
  function tableQuery(table) {
    const filters = [];
    const builder = {
      select: () => builder,
      order: () => builder,
      limit: () => builder,
      in: () => builder,
      is: () => builder,
      not: () => builder,
      eq: (key, value) => { filters.push(row => row[key] === value); return builder; },
      gte: (key, value) => { filters.push(row => String(row[key]) >= String(value)); return builder; },
      range: () => builder,
      then: (resolve, reject) => Promise.resolve({ data: (rows[table] || []).filter(row => filters.every(fn => fn(row))), count: (rows[table] || []).length, error: null }).then(resolve, reject)
    };
    return builder;
  }
  const client = {
    auth: {
      getUser: () => Promise.resolve({ data: { user: { id: profile.id } }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } })
    },
    from: table => tableQuery(table)
  };
  const context = {
    GoSVTPlatformDomain: D,
    supabaseClient: client,
    StudentAccount: { getUser: () => ({ id: profile.id }) },
    GoSVTPlatformPreview: false,
    location: { origin: 'https://gosvtmaroc.test' },
    URL, URLSearchParams, Promise, Date, Map, Set, setTimeout, clearTimeout,
    CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options?.detail; } },
    document: { dispatchEvent() {} },
    localStorage: { getItem: key => data.get(key) || null, setItem: (key, value) => data.set(key, String(value)) },
    fetch: () => Promise.reject(new Error('offline catalog refresh')),
    console
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'student-platform-store.js'), 'utf8'), context);
  const store = context.GoSVTPlatformStore.create(profile);
  await store.load();

  assert.equal(store.state.loading, false);
  assert.equal(store.state.cloud, 'partial');
  assert.equal(store.state.ready, true);
  assert.ok(store.state.resources.some(item => item.id === 'cached-course'));
  assert.ok(store.state.errors.includes('catalog-refresh'));
  assert.ok(store.state.events.some(event => event.resource_key === 'lab:genetics'), 'cloud lab events still load from cached fallback');
  assert.equal(store.state.history.length, 1, 'attempt history still restores from cached fallback');
  store.dispose();
});
