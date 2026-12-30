'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const D = require('../student-platform-domain.js');

function loadStore() {
  const profile = D.profile({ id: 'sync-student', role: 'student', study_level: '2BAC', study_track: '2BACSVT' });
  const data = new Map();
  const context = {
    GoSVTPlatformDomain: D,
    supabaseClient: null,
    GoSVTPlatformPreview: false,
    StudentAccount: { getUser: () => ({ id: profile.id }) },
    location: { origin: 'https://gosvtmaroc.test' },
    URL, URLSearchParams, Promise, Date, Map, Set, setTimeout, clearTimeout,
    CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options?.detail; } },
    document: { dispatchEvent() {} },
    localStorage: { getItem: key => data.get(key) || null, setItem: (key, value) => data.set(key, String(value)) },
    console
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'student-platform-store.js'), 'utf8'), context);
  return { profile, store: context.GoSVTPlatformStore.create(profile) };
}

function event(profile, id, resourceKey, payload) {
  return { id, student_id: profile.id, event_kind: 'lab', resource_key: resourceKey, payload, occurred_at: '2026-12-30T10:00:00.000Z' };
}

test('live guided lab notices are accepted only with sanitized values', () => {
  const { profile, store } = loadStore();
  const trialId = '50000000-0000-4000-8000-000000000001';
  const checkId = '50000000-0000-4000-8000-000000000002';

  assert.equal(store.ingestLabEvent(event(profile, trialId, 'lab:genetics', {
    parameters: { mother: 'Aa', father: 'AA' }, result: { dominant: 100 }, model: 'illustrative-v1'
  })), true);
  const trial = store.state.events.find(item => item.id === trialId);
  assert.deepEqual(JSON.parse(JSON.stringify(trial.payload)), { parameters: { mother: 'Aa', father: 'AA' }, model: 'illustrative-v1' });

  assert.equal(store.ingestLabEvent(event(profile, '50000000-0000-4000-8000-000000000003', 'lab:genetics', {
    parameters: { mother: 'XX', father: 'AA' }, model: 'illustrative-v1'
  })), false, 'invalid allele values are rejected');

  assert.equal(store.ingestLabEvent(event(profile, checkId, 'lab:soil', {
    lab: 'soil', source: 'guided-check', kind: 'understanding-check', selected: 9, correct: true, model: 'illustrative-check-v1'
  })), true);
  const check = store.state.events.find(item => item.id === checkId);
  assert.equal(check.payload.selected, 2, 'check selection is clamped to a valid option index');
  assert.equal(check.payload.correct, true);

  assert.equal(store.ingestLabEvent(event(profile, '50000000-0000-4000-8000-000000000004', 'lab:soil', {
    lab: 'genetics', source: 'guided-check', kind: 'understanding-check', selected: 0, correct: true
  })), false, 'a check event cannot claim another experiment');
  store.dispose();
});

test('enzyme lab events are validated and clamped to the model ranges', () => {
  const { profile, store } = loadStore();
  const trialId = '50000000-0000-4000-8000-000000000010';

  assert.equal(store.ingestLabEvent(event(profile, trialId, 'lab:enzyme', {
    parameters: { temperature: 37, ph: 7, substrate: 60 }, result: { activity: 87 }, model: 'illustrative-v1'
  })), true);
  const saved = store.state.events.find(item => item.id === trialId);
  assert.deepEqual(JSON.parse(JSON.stringify(saved.payload)), { parameters: { temperature: 37, ph: 7, substrate: 60 }, model: 'illustrative-v1' });

  assert.equal(store.ingestLabEvent(event(profile, '50000000-0000-4000-8000-000000000011', 'lab:enzyme', {
    parameters: { temperature: 99, ph: 20, substrate: 500 }, model: 'illustrative-v1'
  })), true);
  const clamped = store.state.events.find(item => item.id === '50000000-0000-4000-8000-000000000011');
  assert.deepEqual(JSON.parse(JSON.stringify(clamped.payload.parameters)), { temperature: 60, ph: 14, substrate: 100 });

  assert.equal(store.ingestLabEvent(event(profile, '50000000-0000-4000-8000-000000000012', 'lab:enzyme', {
    parameters: { temperature: 'bad', ph: 7, substrate: 60 }, model: 'illustrative-v1'
  })), false, 'non-numeric enzyme parameters are rejected');
  assert.equal(store.ingestLabEvent(event(profile, '50000000-0000-4000-8000-000000000013', 'lab:enzyme', {
    parameters: { temperature: 37, ph: 7 }, model: 'illustrative-v1'
  })), false, 'missing enzyme parameters are rejected');
  store.dispose();
});
