'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { root } = require('./helpers.cjs');

const modulePath = path.join(root, 'student-physiology-lab-progress.js');
const moduleCode = fs.readFileSync(modulePath, 'utf8');

function makeStorage(initial) {
  const values = new Map(Object.entries(initial || {}));
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); },
    dump() { return Object.fromEntries(values); }
  };
}

function loadProgress(storage) {
  let counter = 0;
  const context = {
    console,
    setTimeout,
    clearTimeout,
    localStorage: storage,
    document: { readyState: 'complete', addEventListener() {}, getElementById() { return null; } },
    window: {
      crypto: {
        randomUUID() {
          counter += 1;
          const tail = String(counter).padStart(12, '0');
          return '00000000-0000-4000-8000-' + tail;
        }
      }
    }
  };
  context.window.window = context.window;
  vm.runInNewContext(moduleCode, context);
  return context.window.GoSVTPhysiologyProgress;
}

function fakeClient(uid, options = {}) {
  const state = {
    user: uid,
    rows: Array.isArray(options.rows) ? options.rows.slice() : [],
    upserts: []
  };
  const builder = {
    select() { return this; },
    eq() { return this; },
    in() { return this; },
    order() { return this; },
    limit() { return this; },
    then(resolve, reject) {
      return Promise.resolve({ data: state.rows.slice(), error: null }).then(resolve, reject);
    },
    upsert(batch) {
      state.upserts.push(...batch.map(row => JSON.parse(JSON.stringify(row))));
      return Promise.resolve({ error: null });
    }
  };
  const client = {
    auth: {
      async getSession() { return { data: { session: state.user ? { user: { id: state.user } } : null } }; },
      async getUser() { return { data: { user: state.user ? { id: state.user } : null } }; },
      onAuthStateChange(listener) { state.authListener = listener; return { data: { subscription: { unsubscribe() {} } } }; }
    },
    from(table) { state.table = table; return builder; }
  };
  return { client, state };
}

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const UID = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';

test('physiology lab page loads progress module before inline logic and exposes accessible progress status', () => {
  const html = fs.readFileSync(path.join(root, 'student-physiology-lab.html'), 'utf8');
  const progressScript = html.indexOf('<script src="student-physiology-lab-progress.js');
  const inline = html.indexOf("window.GoSVTPhysiologyProgress.create");
  const supabase = html.indexOf('cdn.jsdelivr.net/npm/@supabase/supabase-js@2');
  const config = html.indexOf('supabase-config.js?v=20261230-physiology-progress-v1');
  const sharedLanguage = html.indexOf('/language-system.js');
  assert.ok(progressScript > 0 && progressScript < inline, 'progress module loads before inline logic');
  assert.ok(supabase > 0 && config > supabase && sharedLanguage > config, 'deferred Supabase client/config load before shared language');
  for (const id of ['journey-status', 'quiz-best', 'save-status']) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  assert.match(html, /id="journey-status" role="status" aria-live="polite"/);
  assert.match(html, /id="save-status" role="status" aria-live="polite"/);
  assert.match(html, /classList\.add\('is-visited'\)/);
  assert.ok(!/\b(confirm|prompt)\s*\(/.test(html), 'page does not introduce blocking dialogs');
  assert.ok(!/\balert\s*\(/.test(html), 'page does not introduce blocking alerts');
  assert.ok(!/service_role|password|access_token/i.test(html), 'page contains no secrets');
  assert.ok(!/service_role|password|access_token/i.test(moduleCode), 'progress module contains no secrets');
  assert.ok(!/\b(confirm|prompt|alert)\s*\(/.test(moduleCode), 'progress module does not open blocking dialogs');
  assert.ok(moduleCode.includes("event_kind: 'lab'"));
  assert.ok(moduleCode.includes("resource_key: 'physiology:' + system"));
  assert.ok(moduleCode.includes('upsert(batch, { onConflict: \'id\', ignoreDuplicates: true })'));
  assert.ok(!moduleCode.includes('.insert('), 'events use idempotent upserts only');
  assert.ok(moduleCode.includes("const STORAGE_PREFIX = 'gosvt-physiology-v1:'"));
  assert.ok(moduleCode.indexOf('function cleanPending') > 0);
});

test('physiology progress persists visited stages, journey completion and best quiz score locally', () => {
  const storage = makeStorage();
  const progress = loadProgress(storage);
  const changes = [];
  const controller = progress.create({ getClient: () => null, onChange: info => changes.push(info) });
  controller.start();
  for (let i = 0; i < 5; i += 1) controller.visit('digestive', i);
  let info = controller.getInfo();
  assert.equal(info.state.systems.digestive.journeyCompleted, true);
  assert.deepEqual(Array.from(info.state.systems.digestive.visited), [true, true, true, true, true]);
  assert.equal(info.pendingCount, 0);
  assert.equal(info.hasProgress, true);
  assert.equal(info.scope, 'guest');

  controller.saveQuiz('digestive', 1, 3, 5, 'fr');
  controller.saveQuiz('digestive', 3, 3, 5, 'fr');
  info = controller.getInfo();
  assert.equal(info.state.systems.digestive.bestScore, 3);
  assert.equal(info.state.systems.digestive.attempts, 2);
  assert.equal(info.state.language, 'fr');
  assert.equal(info.hasProgress, true);

  const stored = JSON.parse(storage.getItem('gosvt-physiology-v1:guest'));
  assert.equal(stored.systems.digestive.journeyCompleted, true);
  assert.equal(stored.systems.digestive.bestScore, 3);
  assert.equal(stored.language, 'fr');
  assert.ok(changes.some(change => change.reason === 'progress'));

  const restored = progress.create({ getClient: () => null, onChange() {} });
  assert.equal(restored.getState().language, 'fr');
  assert.equal(restored.getState().lastSystem, 'digestive');
  assert.equal(restored.getState().systems.digestive.stage, 4);
  assert.equal(restored.getState().systems.digestive.bestScore, 3);
  assert.equal(restored.getState().systems.digestive.attempts, 2);
});

test('physiology progress cleans malformed local state and drops unknown systems or pending rows', () => {
  const progress = loadProgress(makeStorage());
  const clean = progress.cleanState({
    language: 'de',
    lastSystem: 'unknown',
    systems: {
      digestive: { stage: 99, visited: [true, 'yes'], bestScore: -5, attempts: '3' },
      respiratory: { stage: -3, journeyCompleted: true, bestScore: 999, attempts: 2 },
      unknown: { stage: 2, visited: [true] }
    },
    pending: [{ id: 'bad', student_id: UID, event_kind: 'lab', resource_key: 'physiology:unknown' }]
  }, UID);
  assert.equal(clean.language, 'ar');
  assert.equal(clean.lastSystem, 'digestive');
  assert.equal(clean.systems.digestive.stage, 4);
  assert.deepEqual(Array.from(clean.systems.digestive.visited), [true, false, false, false, false]);
  assert.equal(clean.systems.digestive.bestScore, 0);
  assert.equal(clean.systems.digestive.attempts, 3);
  assert.equal(clean.systems.respiratory.stage, 0);
  assert.deepEqual(Array.from(clean.systems.respiratory.visited), [true, true, true, true]);
  assert.equal(clean.systems.respiratory.bestScore, 20);
  assert.equal(clean.systems.respiratory.attempts, 2);
  assert.equal(Object.prototype.hasOwnProperty.call(clean.systems, 'unknown'), false);
  assert.equal(clean.pending.length, 0);
});

test('signed-in physiology progress syncs journey and quiz events through the existing learning event contract', async () => {
  const storage = makeStorage();
  const { client, state } = fakeClient(UID);
  const progress = loadProgress(storage);
  const controller = progress.create({ getClient: () => client, onChange() {} });
  controller.start();
  await wait(20);
  assert.equal(controller.getInfo().scope, UID);
  assert.equal(controller.getInfo().status, 'synced');

  for (let i = 0; i < 5; i += 1) controller.visit('digestive', i);
  const journeyNotice = JSON.parse(storage.getItem('gosvt-laboratory-notice'));
  assert.equal(journeyNotice.studentId, UID);
  assert.equal(journeyNotice.lab, 'physiology');
  assert.equal(journeyNotice.event.resource_key, 'physiology:digestive');
  assert.equal(journeyNotice.event.payload.kind, 'journey-complete');
  await controller.flush();
  await wait(10);
  assert.equal(state.upserts.length, 1);
  const journey = state.upserts[0];
  assert.equal(journey.student_id, UID);
  assert.equal(journey.event_kind, 'lab');
  assert.equal(journey.resource_key, 'physiology:digestive');
  assert.equal(journey.payload.source, 'physiology-lab');
  assert.equal(journey.payload.kind, 'journey-complete');
  assert.equal(journey.payload.stagesVisited, 5);
  assert.equal(controller.getInfo().pendingCount, 0);
  assert.equal(controller.getInfo().status, 'synced');

  controller.saveQuiz('digestive', 2, 3, 5, 'ar');
  controller.saveQuiz('digestive', 3, 3, 5, 'ar');
  await controller.flush();
  await wait(10);
  assert.equal(state.upserts.length, 3, 'each finished quiz attempt is queued once');
  assert.equal(state.upserts[1].payload.kind, 'quiz-complete');
  assert.equal(state.upserts[1].payload.score, 2);
  assert.equal(state.upserts[2].payload.score, 3);
  assert.equal(state.upserts[2].payload.total, 3);
  assert.equal(controller.getInfo().pendingCount, 0);
  assert.equal(controller.getInfo().state.systems.digestive.bestScore, 3);
  const quizNotice = JSON.parse(storage.getItem('gosvt-laboratory-notice'));
  assert.equal(quizNotice.lab, 'physiology');
  assert.equal(quizNotice.event.payload.kind, 'quiz-complete');
  assert.equal(quizNotice.event.payload.score, 3);
  assert.ok(storage.getItem('gosvt-physiology-v1:' + UID), 'account progress is saved under account scope');
});

test('cloud hydration restores physiology best score and journey completion on a new device', async () => {
  const rows = [{
    id: '33333333-3333-4333-8333-333333333333',
    student_id: UID,
    event_kind: 'lab',
    resource_key: 'physiology:respiratory',
    payload: { system: 'respiratory', source: 'physiology-lab', kind: 'quiz-complete', score: 3, total: 3, stagesVisited: 4, language: 'fr' },
    occurred_at: new Date().toISOString()
  }];
  const { client } = fakeClient(UID, { rows });
  const progress = loadProgress(makeStorage());
  const controller = progress.create({ getClient: () => client, onChange() {} });
  controller.start();
  await wait(30);
  const info = controller.getInfo();
  assert.equal(info.scope, UID);
  const entry = info.state.systems.respiratory;
  assert.equal(entry.bestScore, 3);
  assert.equal(entry.attempts, 1);
  assert.equal(entry.journeyCompleted, true);
  assert.deepEqual(Array.from(entry.visited), [true, true, true, true]);
  assert.equal(info.status, 'synced');
});

test('pending physiology events stay local when the active cloud session belongs to another account', async () => {
  const storage = makeStorage();
  const { client, state } = fakeClient(UID);
  const progress = loadProgress(storage);
  const controller = progress.create({ getClient: () => client, onChange() {} });
  controller.start();
  await wait(20);
  assert.equal(controller.getInfo().scope, UID);

  state.user = OTHER;
  controller.saveQuiz('respiratory', 2, 3, 0, 'ar');
  await wait(30);
  const info = controller.getInfo();
  assert.equal(state.upserts.length, 0);
  assert.equal(info.pendingCount, 1);
  assert.equal(info.status, 'pending');
  const stored = JSON.parse(storage.getItem('gosvt-physiology-v1:' + UID));
  assert.equal(stored.pending.length, 1);
  assert.equal(stored.pending[0].student_id, UID);
  assert.equal(stored.systems.respiratory.bestScore, 2);
});
