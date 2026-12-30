'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {browser, query, flush} = require('./helpers.cjs');

function authFixture(profileResult) {
  const b = browser();
  const c = b.context;
  c.document.readyState = 'complete';
  let switched = 0, academicReads = 0;
  const person = {id: 'profile-fixture-user', email: 'fixture@example.invalid', user_metadata: {display_name: 'Fixture User'}};
  c.supabaseClient = {
    auth: {
      onAuthStateChange: () => ({data: {subscription: {unsubscribe() {}}}}),
      getSession: async () => ({data: {session: {user: person}}, error: null})
    },
    from: table => {
      if (table === 'student_academic_profiles') {
        academicReads += 1;
        return query({data: {study_level: '2BAC', study_track: '2BACSVT'}, error: null});
      }
      return query(profileResult);
    }
  };
  c.StudentSpace = {
    refresh() {},
    getProfiles: () => ({}),
    createProfile: () => { switched += 1; return 'fixture-profile'; },
    switchProfile: () => { switched += 1; }
  };
  b.load('student-account.js');
  return {b, c, switched: () => switched, academicReads: () => academicReads};
}

test('a failed profile lookup fails closed instead of opening a student workspace for an unknown role', async () => {
  const f = authFixture({data: null, error: new Error('Fixture profile timeout')});
  await flush();
  const account = f.c.StudentAccount;
  assert.equal(account.isLoggedIn(), true);
  assert.equal(account.isReady(), true);
  assert.equal(account.getProfile(), null, 'unknown role must not fall back to student');
  assert.equal(account.hasProfileError(), true);
  assert.equal(f.switched(), 0, 'no local student profile may be created or activated');
  assert.equal(f.academicReads(), 0, 'student-only academic tables must not be queried');

  const container = {innerHTML: '', querySelector: () => null};
  account.renderGate(container);
  assert.match(container.innerHTML, /data-retry-profile/);
  assert.match(container.innerHTML, /data-logout-profile/);
  assert.match(container.innerHTML, /تعذر/);
  assert.doesNotMatch(container.innerHTML, /gs-auth-tabs/);
});

test('an unsupported profile role cannot enter the student workspace', async () => {
  const f = authFixture({data: {id: 'profile-fixture-user', display_name: 'Guardian', role: 'guardian'}, error: null});
  await flush();
  const account = f.c.StudentAccount;
  assert.equal(account.getProfile(), null);
  assert.equal(account.hasProfileError(), true);
  assert.equal(f.switched(), 0);
});

test('a verified teacher profile is preserved without reading student academic tables', async () => {
  const f = authFixture({data: {id: 'profile-fixture-user', display_name: 'Teacher', role: 'teacher'}, error: null});
  await flush();
  const account = f.c.StudentAccount;
  assert.equal(account.hasProfileError(), false);
  assert.equal(account.getProfile().role, 'teacher');
  assert.equal(f.academicReads(), 0);
});
