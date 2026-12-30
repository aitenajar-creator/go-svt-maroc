const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const D = require('../student-platform-domain.js');

function tableQuery(rows) {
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
    then: (resolve, reject) => Promise.resolve().then(() => {
      let list = rows.filter(row => filters.every(fn => fn(row)));
      if (bounds) list = list.slice(bounds[0], bounds[1] + 1);
      return { data: list, count: list.length, error: null };
    }).then(resolve, reject),
    maybeSingle: () => Promise.resolve({ data: null, error: null })
  };
  return builder;
}

test('lab completions stay loaded beyond the 30-day focus window', async () => {
  const profile = D.profile({ id: 'retention-student', role: 'student', study_level: '2BAC', study_track: '2BACSVT' });
  const now = Date.now();
  const rows = {
    student_learning_events: [
      { id: '30000000-0000-4000-8000-000000000001', student_id: profile.id, event_kind: 'lab', resource_key: 'laboratory:microscope-lab', payload: { station: 'microscope-lab' }, occurred_at: '2026-01-15T10:00:00.000Z' },
      { id: '30000000-0000-4000-8000-000000000002', student_id: profile.id, event_kind: 'focus', resource_key: 'focus:old', payload: { seconds: 600 }, occurred_at: '2026-01-15T10:00:00.000Z' },
      { id: '30000000-0000-4000-8000-000000000003', student_id: profile.id, event_kind: 'focus', resource_key: 'focus:recent', payload: { seconds: 900 }, occurred_at: new Date(now - 86400000).toISOString() }
    ],
    student_favorites: [],
    learning_resources: [],
    learning_assessments: [],
    private_student_lessons: [],
    site_content_items: [],
    learning_attempts: []
  };
  const client = {
    auth: { getUser: async () => ({ data: { user: { id: profile.id } }, error: null }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
    storage: { from: () => ({ getPublicUrl: name => ({ data: { publicUrl: 'https://storage.example.invalid/' + name } }) }) },
    from: table => tableQuery(rows[table] || [])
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
    fetch: async () => ({ ok: true, json: async () => ({ resources: [] }) }),
    console
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'student-platform-store.js'), 'utf8'), context);
  const store = context.GoSVTPlatformStore.create(profile);
  await store.load();
  const keys = store.state.events.map(event => event.resource_key);
  assert.ok(keys.includes('laboratory:microscope-lab'), 'old lab completion must remain visible');
  assert.ok(keys.includes('focus:recent'), 'recent focus session must remain visible');
  assert.equal(keys.includes('focus:old'), false, 'old focus sessions stay outside the 30-day window');
  store.dispose();
});
