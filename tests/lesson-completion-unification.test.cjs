'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { source, browser, node, flush } = require('./helpers.cjs');

test('markLessonComplete records an explicit completion even when the lesson was never viewed before', () => {
  const b = browser();
  b.load('student-space.js');
  const s = b.context.StudentSpace;
  const id = s.createProfile('Explicit Student');
  s.switchProfile(id);

  const lessonKey = 'cours/francais/2BAC/2BACSVT/lecon_3.pdf';
  assert.equal(s.markLessonComplete(lessonKey), true);

  const lessons = s.getProfileData(id).progress.lessons;
  const entry = lessons[lessonKey];
  assert.ok(entry, 'missing lesson entry should be created');
  assert.equal(entry.id, lessonKey);
  assert.equal(entry.path, lessonKey);
  assert.equal(entry.title, 'lecon 3');
  assert.equal(entry.category, 'cours');
  assert.equal(entry.lang, 'francais');
  assert.equal(entry.level, '2BAC');
  assert.equal(entry.track, '2BACSVT');
  assert.equal(entry.completed, true);
  assert.equal(entry.viewed, true);
  assert.equal(entry.viewCount, 1);
  assert.equal(entry.attempts, 1);
  assert.ok(entry.completedAt > 0);
  assert.equal(entry.firstViewed, entry.lastViewed);
});

test('markLessonComplete tags private interactive lessons so the student dashboard groups them correctly', () => {
  const b = browser();
  b.load('student-space.js');
  const s = b.context.StudentSpace;
  const id = s.createProfile('Private Lesson Student');
  s.switchProfile(id);

  assert.equal(s.markLessonComplete('private-lesson:8b7cd5b0-5a8e-4f3e-9a5f-1d2c3b4a5e6f'), true);

  const entry = s.getProfileData(id).progress.lessons['private-lesson:8b7cd5b0-5a8e-4f3e-9a5f-1d2c3b4a5e6f'];
  assert.equal(entry.category, 'private');
  assert.equal(entry.lang, '');
  assert.equal(entry.level, '');
  assert.equal(entry.track, '');
  assert.equal(entry.title, 'درس تفاعلي');
  assert.equal(entry.completed, true);
  assert.equal(entry.viewed, true);
});

test('markLessonComplete still refuses malformed legacy entries instead of replacing them', () => {
  const b = browser();
  b.load('student-space.js');
  const s = b.context.StudentSpace;
  const id = s.createProfile('Legacy Student');
  s.switchProfile(id);
  const key = 'cours/arabe/1BAC/1BACSE/legacy.pdf';
  b.context.localStorage.setItem(id + '_gosvt_progress', JSON.stringify({
    lessons: { [key]: 'broken-legacy-value' },
    exercises: {},
    tests: {}
  }));

  assert.equal(s.markLessonComplete(key), false);
  assert.equal(s.getProfileData(id).progress.lessons[key], 'broken-legacy-value');
});

function readerCompletionFixture({ completedRow = null, upsertError = null, sessionStaysCurrent = true } = {}) {
  const created = [];
  const queried = [];
  const savedRows = [];
  let current = true;
  const frameWrap = node();
  frameWrap.after = () => {};
  const elements = { 'lesson-frame-wrap': frameWrap };
  const b = browser({
    user: { id: 'student-reader' },
    id: 'lesson-1',
    lessonSessionIsCurrent: () => current,
    $: id => elements[id] || null,
    client: {
      from: table => ({
        select: columns => {
          const query = {
            eq: (column, value) => {
              queried.push({ table, columns, column, value });
              return query;
            },
            maybeSingle: async () => ({ data: completedRow, error: null })
          };
          return query;
        },
        upsert: async (row, options) => {
          savedRows.push({ table, row, options });
          if (!sessionStaysCurrent) current = false;
          return { error: upsertError };
        }
      })
    }
  });
  const createElement = b.context.document.createElement;
  b.context.document.createElement = () => {
    const el = node();
    created.push(el);
    return el;
  };
  b.run(source('lesson-reader.js').slice(
    source('lesson-reader.js').indexOf(' let markReaderCompletionSaved=null;'),
    source('lesson-reader.js').indexOf(' const banks=[')
  ));
  b.context.document.createElement = createElement;
  const button = created.find(el => el.id === 'gs-lesson-complete');
  const status = created.find(el => el.id === 'gs-lesson-complete-status');
  return { b, button, status, queried, savedRows, frameWrap };
}

test('lesson reader explicit completion saves progress and notifies the learner platform', async () => {
  const { b, button, status, queried, savedRows } = readerCompletionFixture();
  await flush();
  assert.ok(!button.disabled);
  assert.equal(status.textContent, '');
  assert.equal(queried[0].table, 'student_progress');
  assert.ok(queried.some(item => item.column === 'content_key' && item.value === 'private-lesson:lesson-1'));
  assert.ok(queried.some(item => item.column === 'content_type' && item.value === 'lesson'));

  await button.handlers.click();

  assert.equal(savedRows.length, 1);
  assert.equal(savedRows[0].table, 'student_progress');
  assert.equal(savedRows[0].options.onConflict, 'student_id,content_key,content_type');
  assert.equal(savedRows[0].row.student_id, 'student-reader');
  assert.equal(savedRows[0].row.content_key, 'private-lesson:lesson-1');
  assert.equal(savedRows[0].row.content_type, 'lesson');
  assert.equal(savedRows[0].row.completed, true);
  assert.equal(button.disabled, true);
  assert.equal(button.textContent, '✓ تم تسجيل الإنجاز');
  assert.match(status.textContent, /تم حفظ إنجاز/);

  const notice = JSON.parse(b.context.localStorage.getItem('gosvt-progress-notice'));
  assert.equal(notice.studentId, 'student-reader');
  assert.equal(notice.lessonId, 'lesson-1');
});

test('lesson reader shows an already completed lesson as saved without enabling the button', async () => {
  const { button, status } = readerCompletionFixture({ completedRow: { completed: true } });
  await flush();
  assert.equal(button.disabled, true);
  assert.equal(button.textContent, '✓ تم إنجاز هذا الدرس');
  assert.match(status.textContent, /مسجل كمكتمل/);
});

test('lesson reader re-enables completion and reports failure when saving is rejected', async () => {
  const { b, button, status, savedRows } = readerCompletionFixture({ upsertError: new Error('network down') });
  await flush();
  await button.handlers.click();
  assert.equal(savedRows.length, 1);
  assert.equal(button.disabled, false);
  assert.match(status.textContent, /تعذر حفظ الإنجاز/);
  assert.equal(b.context.localStorage.getItem('gosvt-progress-notice'), null);
});

test('lesson reader does not announce success after the account session becomes stale', async () => {
  const { b, button, status } = readerCompletionFixture({ sessionStaysCurrent: false });
  await flush();
  await button.handlers.click();
  assert.doesNotMatch(status.textContent, /تم حفظ إنجاز/);
  assert.equal(b.context.localStorage.getItem('gosvt-progress-notice'), null);
});

test('student platform records private lesson viewing and reacts to reader completion notices', () => {
  const code = source('student-platform.js');
  assert.match(code, /if\(r\.type==='private'\)\{if\(!correction\)window\.StudentSpace\?\.updateProgress\?\.\('lesson',r\.id,\{title:r\.title,path:r\.id\}\)/);
  assert.match(code, /window\.addEventListener\('storage',event=>\{/);
  assert.match(code, /event\.key!=='gosvt-progress-notice'/);
  assert.match(code, /notice\.studentId!==store\.state\.profile\.id/);
  assert.match(code, /available\(\)\.find\(x=>x\.id==='private-lesson:'\+notice\.lessonId&&x\.type==='private'\)/);
  assert.match(code, /window\.StudentSpace\?\.markLessonComplete\?\.\(r\.id\)/);
});
