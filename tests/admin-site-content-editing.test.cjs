'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const admin = fs.readFileSync(path.join(root, 'admin.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'admin.html'), 'utf8');
const start = admin.indexOf('  function buildResourceMetadataUpdate(');
const end = admin.indexOf('\n  function safeName(', start);
assert.ok(start >= 0 && end > start, 'resource metadata update validator must exist');
const context = {};
vm.runInNewContext(admin.slice(start, end) + '\nglobalThis.buildResourceMetadataUpdate = buildResourceMetadataUpdate;', context);
const build = context.buildResourceMetadataUpdate;

const activePdf = {
  id: 'resource-1', title: 'Old title', category: 'cours', audience: 'student',
  language: 'francais', study_level: '2BAC', study_track: '2BACSVT',
  file_name: 'lesson.pdf', mime_type: 'application/pdf', storage_path: 'cours/uuid-lesson.pdf', is_deleted: false
};

test('admin resource metadata updates trim fields, clear optional classification, and never include file or storage fields', () => {
  const payload = build(activePdf, {
    title: '  درس محدث  ', category: 'exercices', language: 'arabe',
    study_level: '2BAC', study_track: '',
    audience: 'teacher', storage_path: 'tampered', file_sha256: 'tampered'
  });
  assert.deepEqual(JSON.parse(JSON.stringify(payload)), {
    title: 'درس محدث', category: 'exercices', language: 'arabe',
    study_level: '2BAC', study_track: null
  });
  const unclassified = build({ ...activePdf, category: 'divers', audience: 'shared' }, {
    title: 'مورد مشترك', category: 'divers', language: '', study_level: '', study_track: ''
  });
  assert.equal(unclassified.language, null);
  assert.equal(unclassified.study_level, null);
  assert.equal(unclassified.study_track, null);
});

test('admin resource metadata updates reject invalid title, category, language, level, track, or hidden rows', () => {
  const base = { title: 'عنوان صالح', category: 'cours', language: 'arabe', study_level: '1BAC', study_track: '1BACSE' };
  assert.throws(() => build({ ...activePdf, is_deleted: true }, base), /مخفي/);
  assert.throws(() => build(activePdf, { ...base, title: ' ' }), /عنوان المورد/);
  assert.throws(() => build(activePdf, { ...base, category: 'unknown' }), /تصنيف المورد/);
  assert.throws(() => build(activePdf, { ...base, language: 'english' }), /لغة المورد/);
  assert.throws(() => build(activePdf, { ...base, study_level: 'BAC' }), /المستوى الدراسي/);
  assert.throws(() => build(activePdf, { ...base, study_track: '2BACSVT' }), /الشعبة/);
  assert.throws(() => build({ ...activePdf, category: 'divers' }, { ...base, category: 'cours', language: '', study_level: '' }), /اللغة والمستوى/);
});

test('admin resource metadata updates preserve audience storage boundaries and interactive HTML rules', () => {
  const base = { title: 'عنوان صالح', category: 'ressources', language: 'arabe', study_level: 'TC', study_track: 'TCS' };
  assert.throws(() => build({ ...activePdf, audience: 'teacher' }, base), /لا يطابق التصنيف/);
  assert.throws(() => build({ ...activePdf, audience: 'unknown' }, base), /جمهور المورد/);
  const shared = build({ ...activePdf, audience: 'shared' }, { ...base, category: 'divers' });
  assert.equal(shared.category, 'divers');
  const interactive = { ...activePdf, category: 'exercices', file_name: 'exercise.html', mime_type: 'text/html' };
  assert.throws(() => build(interactive, { ...base, category: 'cours' }), /HTML التفاعلية/);
  assert.throws(() => build({ ...interactive, audience: 'shared' }, { ...base, category: 'exercices' }), /لا يطابق التصنيف|HTML التفاعلية/);
  assert.equal(build(interactive, { ...base, category: 'examens' }).category, 'examens');
});

test('admin library renders an edit action and scopes metadata updates to active rows after session checks', () => {
  assert.match(admin, /edit\.textContent = 'تعديل البيانات'/);
  assert.match(admin, /edit\.addEventListener\('click', \(\) => startResourceEdit\(item\)\)/);
  assert.match(admin, /if \(!item\.is_deleted\) actions\.append\(edit, del\);\s*else actions\.append\(del\);/);
  const handlerStart = admin.indexOf("$('resource-edit-form').addEventListener('submit'");
  const handlerEnd = admin.indexOf("$('import-static-fiches').addEventListener", handlerStart);
  assert.ok(handlerStart >= 0 && handlerEnd > handlerStart);
  const handler = admin.slice(handlerStart, handlerEnd);
  assert.match(handler, /buildResourceMetadataUpdate\(item,/);
  assert.match(handler, /if \(!sessionIsCurrent\(\)\) throw new Error/);
  assert.match(handler, /const updateQuery = client\.from\('site_content_items'\)\s*\.update\(payload\)\s*\.eq\('id', item\.id\)\s*\.eq\('is_deleted', false\);/);
  assert.match(handler, /if \(uploadedPath && item\.storage_path\) updateQuery\.eq\('storage_path', item\.storage_path\);/);
  assert.doesNotMatch(handler, /audience\s*:/);
  assert.match(handler, /Object\.assign\(item, payload\)/);
  assert.match(admin, /if \(editingId && !resourceCache\.some\(item => item\.id === editingId && !item\.is_deleted\)\) hideResourceEdit\(\);/);
});

test('admin page exposes the metadata edit form and clears it with the admin session', () => {
  for (const id of ['resource-edit-form', 'resource-edit-id', 'resource-edit-title', 'resource-edit-category', 'resource-edit-language', 'resource-edit-level', 'resource-edit-track', 'resource-edit-file', 'resource-edit-info', 'resource-edit-cancel', 'resource-edit-message']) {
    assert.ok(html.includes('id="' + id + '"'), 'missing admin edit control ' + id);
  }
  assert.ok(html.includes('admin.js?v=20261230-admin-resource-file-replace-v1'));
  assert.match(admin, /const resourceEditForm = \$\('resource-edit-form'\);\s*if \(resourceEditForm\) \{ resourceEditForm\.reset\(\); resourceEditForm\.hidden = true; \}/);
  assert.match(admin, /\$\('resource-edit-cancel'\)\.addEventListener\('click'/);
  assert.match(admin, /تعديل البيانات لا يغيّر الملف المرفوع ولا رابط تخزينه/);
});
