'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { root } = require('./helpers.cjs');

const modulePath = path.join(root, 'student-molecular-lab-progress.js');
const moduleCode = fs.readFileSync(modulePath, 'utf8');
const labCode = fs.readFileSync(path.join(root, 'student-molecular-lab.js'), 'utf8');

function makeStorage(initial) {
  const values = new Map(Object.entries(initial || {}));
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); }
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
  return context.window.GoSVTMolecularProgress;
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

test('molecular lab page loads the progress module first and exposes accessible progress status', () => {
  const html = fs.readFileSync(path.join(root, 'student-molecular-lab.html'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'student-molecular-lab.css'), 'utf8');
  const progressScript = html.indexOf('<script src="student-molecular-lab-progress.js');
  const labScript = html.indexOf('<script src="student-molecular-lab.js');
  const supabase = html.indexOf('cdn.jsdelivr.net/npm/@supabase/supabase-js@2');
  const config = html.indexOf('supabase-config.js?v=20261230-molecular-progress-v1');
  const sharedLanguage = html.indexOf('/language-system.js');
  assert.ok(progressScript > 0 && progressScript < labScript, 'progress module loads before the lab script');
  assert.ok(supabase > 0 && config > supabase && sharedLanguage > config, 'deferred Supabase client/config load before shared language');
  for (const id of ['ml-journey-status', 'ml-save-status']) {
    assert.match(html, new RegExp('id="' + id + '" role="status" aria-live="polite"'));
  }
  assert.match(html, /student-molecular-lab\.css\?v=20261230-molecular-progress-v1/);
  assert.match(css, /\.ml-parts button\.is-explored::after/);
  assert.ok(!/\b(confirm|prompt|alert)\s*\(/.test(html), 'page does not introduce blocking dialogs');
  assert.ok(!/\b(confirm|prompt|alert)\s*\(/.test(labCode), 'lab script does not introduce blocking dialogs');
  assert.ok(!/\b(confirm|prompt|alert)\s*\(/.test(moduleCode), 'progress module does not open blocking dialogs');
  assert.ok(!/service_role|password|access_token/i.test(html), 'page contains no secrets');
  assert.ok(!/service_role|password|access_token/i.test(moduleCode), 'progress module contains no secrets');
  assert.ok(labCode.includes('window.GoSVTMolecularProgress.create'));
  assert.ok(moduleCode.includes("event_kind: 'lab'"));
  assert.ok(moduleCode.includes("resource_key: 'molecular:' + model"));
  assert.ok(moduleCode.includes("upsert(batch, { onConflict: 'id', ignoreDuplicates: true })"));
  assert.ok(!moduleCode.includes('.insert('), 'events use idempotent upserts only');
  assert.ok(moduleCode.includes("const STORAGE_PREFIX = 'gosvt-molecular-v1:'"));
  assert.ok(moduleCode.indexOf('function cleanPending') > 0);
});

test('molecular progress persists visited parts, completed models, language and active model locally', () => {
  const storage = makeStorage();
  const progress = loadProgress(storage);
  const changes = [];
  const controller = progress.create({ getClient: () => null, onChange: info => changes.push(info) });
  controller.start();
  for (let i = 0; i < 6; i += 1) controller.visitPart('plant', i);
  let info = controller.getInfo();
  assert.equal(info.state.models.plant.completed, true);
  assert.deepEqual(Array.from(info.state.models.plant.visited), [true, true, true, true, true, true]);
  assert.equal(info.pendingCount, 0);
  assert.equal(info.hasProgress, true);
  assert.equal(info.scope, 'guest');

  controller.visitPart('animal', 1);
  controller.setLanguage('fr');
  info = controller.getInfo();
  assert.equal(info.state.language, 'fr');
  assert.equal(info.state.model, 'animal');
  assert.equal(info.state.models.animal.part, 1);
  assert.equal(info.state.models.animal.visited[1], true);
  assert.equal(info.state.models.animal.completed, false);

  const stored = JSON.parse(storage.getItem('gosvt-molecular-v1:guest'));
  assert.equal(stored.models.plant.completed, true);
  assert.equal(stored.models.animal.visited[1], true);
  assert.equal(stored.language, 'fr');
  assert.ok(changes.some(change => change.reason === 'progress'));

  const restored = progress.create({ getClient: () => null, onChange() {} });
  assert.equal(restored.getState().language, 'fr');
  assert.equal(restored.getState().model, 'animal');
  assert.equal(restored.getState().models.plant.completed, true);
  assert.equal(restored.getState().models.animal.part, 1);
  assert.equal(restored.getState().models.animal.visited[1], true);
});

test('molecular progress cleans malformed local state and drops unknown models or pending rows', () => {
  const progress = loadProgress(makeStorage());
  const clean = progress.cleanState({
    language: 'de',
    model: 'unknown',
    models: {
      plant: { part: 99, visited: [true, 'yes'], completed: false },
      animal: { part: -3, completed: true },
      dna: { part: '2', visited: [true, false, true] },
      unknown: { part: 1, visited: [true] }
    },
    pending: [{ id: 'bad', student_id: UID, event_kind: 'lab', resource_key: 'molecular:unknown' }]
  }, UID);
  assert.equal(clean.language, 'ar');
  assert.equal(clean.model, 'plant');
  assert.equal(clean.models.plant.part, 5);
  assert.deepEqual(Array.from(clean.models.plant.visited), [true, false, false, false, false, false]);
  assert.equal(clean.models.animal.part, 0);
  assert.equal(clean.models.animal.completed, true);
  assert.deepEqual(Array.from(clean.models.animal.visited), [true, true, true, true, true]);
  assert.equal(clean.models.dna.part, 2);
  assert.deepEqual(Array.from(clean.models.dna.visited), [true, false, true]);
  assert.equal(Object.prototype.hasOwnProperty.call(clean.models, 'unknown'), false);
  assert.equal(clean.pending.length, 0);
});

test('signed-in molecular progress syncs model completion through the existing learning event contract', async () => {
  const storage = makeStorage();
  const { client, state } = fakeClient(UID);
  const progress = loadProgress(storage);
  const controller = progress.create({ getClient: () => client, onChange() {} });
  controller.start();
  await wait(20);
  assert.equal(controller.getInfo().scope, UID);
  assert.equal(controller.getInfo().status, 'synced');

  for (let i = 0; i < 5; i += 1) controller.visitPart('animal', i);
  const animalNotice = JSON.parse(storage.getItem('gosvt-laboratory-notice'));
  assert.equal(animalNotice.studentId, UID);
  assert.equal(animalNotice.lab, 'molecular');
  assert.equal(animalNotice.event.resource_key, 'molecular:animal');
  assert.equal(animalNotice.event.payload.kind, 'model-complete');
  await controller.flush();
  await wait(10);
  assert.equal(state.upserts.length, 1);
  const event = state.upserts[0];
  assert.equal(event.student_id, UID);
  assert.equal(event.event_kind, 'lab');
  assert.equal(event.resource_key, 'molecular:animal');
  assert.equal(event.payload.source, 'molecular-lab');
  assert.equal(event.payload.kind, 'model-complete');
  assert.equal(event.payload.model, 'animal');
  assert.equal(event.payload.partsExplored, 5);
  assert.equal(event.payload.totalParts, 5);
  assert.equal(controller.getInfo().pendingCount, 0);
  assert.equal(controller.getInfo().status, 'synced');
  assert.ok(storage.getItem('gosvt-molecular-v1:' + UID), 'account progress is saved under account scope');

  for (let i = 0; i < 3; i += 1) controller.visitPart('dna', i);
  await controller.flush();
  await wait(10);
  assert.equal(state.upserts.length, 2);
  assert.equal(state.upserts[1].resource_key, 'molecular:dna');
  assert.equal(state.upserts[1].payload.partsExplored, 3);
  assert.equal(JSON.parse(storage.getItem('gosvt-laboratory-notice')).event.resource_key, 'molecular:dna');
  assert.equal(controller.getInfo().pendingCount, 0);
});

test('cloud hydration restores completed molecular models on a new device', async () => {
  const rows = [{
    id: '33333333-3333-4333-8333-333333333333',
    student_id: UID,
    event_kind: 'lab',
    resource_key: 'molecular:plant',
    payload: { model: 'plant', source: 'molecular-lab', kind: 'model-complete', partsExplored: 6, totalParts: 6, language: 'fr' },
    occurred_at: new Date().toISOString()
  }];
  const { client } = fakeClient(UID, { rows });
  const progress = loadProgress(makeStorage());
  const controller = progress.create({ getClient: () => client, onChange() {} });
  controller.start();
  await wait(30);
  const info = controller.getInfo();
  assert.equal(info.scope, UID);
  assert.equal(info.state.models.plant.completed, true);
  assert.deepEqual(Array.from(info.state.models.plant.visited), [true, true, true, true, true, true]);
  assert.equal(info.hasProgress, true);
  assert.equal(info.status, 'synced');
});

test('pending molecular events stay local when the active cloud session belongs to another account', async () => {
  const storage = makeStorage();
  const { client, state } = fakeClient(UID);
  const progress = loadProgress(storage);
  const controller = progress.create({ getClient: () => client, onChange() {} });
  controller.start();
  await wait(20);
  assert.equal(controller.getInfo().scope, UID);

  state.user = OTHER;
  for (let i = 0; i < 3; i += 1) controller.visitPart('dna', i);
  await wait(30);
  const info = controller.getInfo();
  assert.equal(state.upserts.length, 0);
  assert.equal(info.pendingCount, 1);
  assert.equal(info.status, 'pending');
  const stored = JSON.parse(storage.getItem('gosvt-molecular-v1:' + UID));
  assert.equal(stored.pending.length, 1);
  assert.equal(stored.pending[0].student_id, UID);
  assert.equal(stored.models.dna.completed, true);
});
