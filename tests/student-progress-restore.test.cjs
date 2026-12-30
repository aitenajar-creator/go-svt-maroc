const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const { browser } = require('./helpers.cjs');
const D = require('../student-platform-domain.js');

test('cloud-restored progress rebuilds viewing metadata so dashboards show previous activity', () => {
  const b = browser();
  b.load('student-space.js');
  const s = b.context.StudentSpace;
  const id = s.createProfile('Restore Student');
  s.switchProfile(id);

  const lessonKey = 'cours/francais/2BAC/2BACSVT/lecon_1.pdf';
  const exerciseKey = 'exercices/arabe/2BAC/2BACSVT/exercice_1.pdf';
  s.mergeCloudProgress(id, {
    lessons: {
      [lessonKey]: { id: lessonKey, completed: true, cloudUpdatedAt: '2026-12-20T10:00:00.000Z' }
    },
    exercises: {
      [exerciseKey]: { id: exerciseKey, completed: false, cloudUpdatedAt: '2026-12-21T11:30:00.000Z' }
    }
  });

  const data = s.getProfileData(id);
  const lesson = data.progress.lessons[lessonKey];
  assert.equal(lesson.path, lessonKey);
  assert.equal(lesson.title, 'lecon 1');
  assert.equal(lesson.category, 'cours');
  assert.equal(lesson.lang, 'francais');
  assert.equal(lesson.level, '2BAC');
  assert.equal(lesson.track, '2BACSVT');
  assert.equal(lesson.completed, true);
  assert.equal(lesson.viewed, true);
  assert.equal(lesson.lastViewed, Date.parse('2026-12-20T10:00:00.000Z'));
  assert.equal(lesson.firstViewed, Date.parse('2026-12-20T10:00:00.000Z'));

  const exercise = data.progress.exercises[exerciseKey];
  assert.equal(exercise.path, exerciseKey);
  assert.equal(exercise.category, 'exercices');
  assert.equal(exercise.level, '2BAC');
  assert.equal(exercise.track, '2BACSVT');
  assert.equal(exercise.completed, undefined);
  assert.equal(exercise.viewed, true);
  assert.equal(exercise.lastViewed, Date.parse('2026-12-21T11:30:00.000Z'));

  const stats = s.getDashboardStatsForPath('2BAC', '2BACSVT');
  assert.equal(stats.lessonsViewed, 1);
  assert.equal(stats.completedLessons, 1);
  assert.equal(stats.exercisesDone, 1);
});

test('cloud restore completes local progress without overwriting local viewing details', () => {
  const b = browser();
  b.load('student-space.js');
  const s = b.context.StudentSpace;
  const id = s.createProfile('Merge Student');
  s.switchProfile(id);

  const key = 'cours/arabe/1BAC/1BACSE/detail_local.pdf';
  b.context.localStorage.setItem(id + '_gosvt_progress', JSON.stringify({
    lessons: {
      [key]: {
        id: key,
        path: key,
        title: 'Titre local conservé',
        category: 'cours',
        lang: 'arabe',
        level: '1BAC',
        track: '1BACSE',
        viewed: true,
        lastViewed: 1000,
        firstViewed: 900,
        completed: false
      }
    },
    exercises: {},
    tests: {}
  }));

  s.mergeCloudProgress(id, {
    lessons: {
      [key]: { id: key, completed: true, cloudUpdatedAt: '2026-12-22T08:00:00.000Z' }
    }
  });

  const local = s.getProfileData(id).progress.lessons[key];
  assert.equal(local.title, 'Titre local conservé');
  assert.equal(local.lastViewed, 1000);
  assert.equal(local.firstViewed, 900);
  assert.equal(local.completed, true);
  assert.equal(local.cloudUpdatedAt, '2026-12-22T08:00:00.000Z');
});

function storeContext({ fetchImpl, initialStorage = {} }) {
  const data = new Map(Object.entries(initialStorage));
  const profile = D.profile({ id: 'cache-student', role: 'student', study_level: '2BAC', study_track: '2BACSVT' });
  const context = {
    GoSVTPlatformDomain: D,
    supabaseClient: null,
    StudentAccount: { getUser: () => ({ id: profile.id }) },
    GoSVTPlatformPreview: false,
    location: { origin: 'https://gosvtmaroc.test' },
    URL, URLSearchParams, Promise, Date, Map, Set, setTimeout, clearTimeout,
    CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options?.detail; } },
    document: { dispatchEvent() {} },
    localStorage: {
      getItem: key => (data.has(key) ? data.get(key) : null),
      setItem: (key, value) => data.set(key, String(value)),
      removeItem: key => data.delete(key)
    },
    fetch: fetchImpl,
    console
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'student-platform-store.js'), 'utf8'), context);
  return { context, profile, data };
}

const cachedResource = {
  id: 'cached-course',
  path: '/cours/francais/2BAC/2BACSVT/cached.pdf',
  title: 'Cours en cache',
  type: 'cours',
  level: '2BAC',
  tracks: ['2BACSVT'],
  language: 'francais'
};
const freshResource = { ...cachedResource, id: 'fresh-course', path: '/cours/francais/2BAC/2BACSVT/fresh.pdf', title: 'Cours actualisé' };

test('the learning platform renders the cached catalog immediately and replaces it after refresh', async () => {
  let resolveFetch;
  const fetchPromise = new Promise(resolve => { resolveFetch = resolve; });
  const { context, profile, data } = storeContext({
    fetchImpl: () => fetchPromise,
    initialStorage: {
      'gosvt-platform-catalog-v1': JSON.stringify({ savedAt: Date.now(), resources: [cachedResource] })
    }
  });
  const store = context.GoSVTPlatformStore.create(profile);
  const loading = store.load();
  assert.equal(store.state.ready, true);
  assert.deepEqual(Array.from(store.state.resources, item => item.id), ['cached-course']);

  resolveFetch({ ok: true, json: async () => ({ resources: [freshResource] }) });
  await loading;
  assert.deepEqual(Array.from(store.state.resources, item => item.id), ['fresh-course']);
  const saved = JSON.parse(data.get('gosvt-platform-catalog-v1'));
  assert.deepEqual(Array.from(saved.resources, item => item.id), ['fresh-course']);
  assert.ok(Date.now() - saved.savedAt < 5000);
  store.dispose();
});

test('a network catalog failure keeps a previously cached catalog usable instead of an empty workspace', async () => {
  const { context, profile } = storeContext({
    fetchImpl: async () => { throw new Error('offline'); },
    initialStorage: {
      'gosvt-platform-catalog-v1': JSON.stringify({ savedAt: Date.now(), resources: [cachedResource] })
    }
  });
  const store = context.GoSVTPlatformStore.create(profile);
  await store.load();
  assert.equal(store.state.ready, true);
  assert.deepEqual(Array.from(store.state.resources, item => item.id), ['cached-course']);
  assert.equal(store.state.errors.includes('catalog-refresh'), true);
  assert.equal(store.state.errors.includes('catalog'), false);
  store.dispose();
});
