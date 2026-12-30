'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { source, between, browser, query } = require('./helpers.cjs');

const admin = source('admin.js');
const constants = admin.slice(admin.indexOf('  const MAX_FILE_SIZE'), admin.indexOf('  const categoryLabels'));
const helpers = admin.slice(admin.indexOf('  function buildResourceMetadataUpdate('), admin.indexOf('  function publicUrl('));
const bucketHelper = admin.slice(admin.indexOf('  function storageBucketFor('), admin.indexOf('  async function resourceAccessUrl('));
const submitLine = "  $('resource-edit-form').addEventListener('submit', async event => {";
const handlerBlock = between(admin, submitLine, "  $('import-static-fiches').addEventListener");
const handlerBody = handlerBlock.slice(submitLine.length, handlerBlock.lastIndexOf('  });'));
const fileHash = 'a'.repeat(64);

function fileValidator() {
  const b = browser();
  b.run(constants + '\n' + helpers + '\nglobalThis.validateReplacement = buildResourceReplacementFile;');
  return b.context.validateReplacement;
}

async function mountEdit({ item, fields = {}, replacement = null, duplicate = false, updateError = null, missingRow = false, removeOldError = null, staleAfterUpload = false } = {}) {
  const events = [], uploads = [], removes = [], operations = [], messages = [];
  let hidden = 0, loaded = 0, currentUser = { id: 'admin-1' };
  const selected = item || {
    id: 'resource-1', title: 'Old title', category: 'cours', audience: 'student',
    language: 'francais', study_level: '2BAC', study_track: '2BACSVT',
    file_name: 'lesson.pdf', mime_type: 'application/pdf', size_bytes: 1024,
    storage_path: 'cours/uuid-old-lesson.pdf', file_sha256: 'b'.repeat(64), is_deleted: false
  };
  const values = {
    'resource-edit-id': { value: selected.id },
    'resource-edit-title': { value: fields.title ?? selected.title },
    'resource-edit-category': { value: fields.category ?? selected.category },
    'resource-edit-language': { value: fields.language ?? (selected.language || '') },
    'resource-edit-level': { value: fields.level ?? (selected.study_level || '') },
    'resource-edit-track': { value: fields.track ?? (selected.study_track || '') },
    'resource-edit-file': { files: replacement ? [replacement] : [] },
    'resource-edit-message': { textContent: '', className: 'message' }
  };
  const b = browser();
  const client = {
    from(table) {
      const ops = []; operations.push({ table, ops });
      return query(operation => {
        if (table === 'site_content_items' && operation.some(op => op[0] === 'update')) {
          events.push('update');
          if (updateError) return { data: null, error: updateError };
          if (missingRow) return { data: null, error: null };
          return { data: { id: selected.id }, error: null };
        }
        if (table === 'site_content_items' && operation.some(op => op[0] === 'select')) {
          events.push('duplicate-check');
          return { data: duplicate ? [{ id: 'other-resource' }] : [], error: null };
        }
        return { data: null, error: null };
      }, ops);
    }
  };
  const storage = {
    from(bucket) {
      return {
        upload: async (path, body, opts) => {
          events.push('upload');
          uploads.push({ bucket, path, body, opts });
          if (staleAfterUpload) currentUser = null;
          return { error: null };
        },
        remove: async paths => {
          events.push('remove');
          const list = Array.from(paths);
          removes.push({ bucket, paths: list });
          return { error: removeOldError && list[0] === selected.storage_path ? removeOldError : null };
        }
      };
    }
  };
  const context = b.context;
  context.client = client;
  client.storage = storage;
  context.resourceCache = [selected];
  context.adminSessionGeneration = 1;
  Object.defineProperty(context, 'currentUser', { get: () => currentUser, set: value => { currentUser = value; }, configurable: true });
  context.$ = id => values[id] || null;
  context.message = (node, text, kind) => messages.push({ node, text: text || '', kind });
  context.hideResourceEdit = () => { hidden++; };
  context.loadResources = async () => { loaded++; };
  context.getFileSha256 = async () => fileHash;
  b.run(constants + '\n' + helpers + '\n' + bucketHelper + '\nglobalThis.saveEdit = async event => {' + handlerBody + '\n};');
  const button = { disabled: false };
  const event = { preventDefault() {}, currentTarget: { querySelector: selector => selector === 'button[type="submit"]' ? button : null } };
  await context.saveEdit(event);
  return { selected, values, events, uploads, removes, operations, messages, get hidden() { return hidden; }, get loaded() { return loaded; }, button };
}

test('replacement file validation accepts supported types and rejects invalid size, MIME, or empty files', () => {
  const validate = fileValidator();
  assert.deepEqual(JSON.parse(JSON.stringify(validate({ name: 'lesson.pdf', type: 'application/octet-stream', size: 2048 }))), {
    file_name: 'lesson.pdf', mime_type: 'application/pdf', size_bytes: 2048
  });
  assert.equal(validate({ name: 'sheet.docx', type: '', size: 10 }).mime_type, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  assert.equal(validate({ name: 'exercise.html', type: 'text/html', size: 100 }).mime_type, 'text/html');
  assert.throws(() => validate(null), /اختيار ملف بديل/);
  assert.throws(() => validate({ name: '  ', type: 'application/pdf', size: 10 }), /اسم الملف/);
  assert.throws(() => validate({ name: 'empty.pdf', type: 'application/pdf', size: 0 }), /حجم الملف/);
  assert.throws(() => validate({ name: 'huge.pdf', type: 'application/pdf', size: 50 * 1024 * 1024 + 1 }), /50MB/);
  assert.throws(() => validate({ name: 'huge.html', type: 'text/html', size: 10 * 1024 * 1024 + 1 }), /HTML/);
  assert.throws(() => validate({ name: 'program.exe', type: 'application/x-msdownload', size: 10 }), /نوع الملف غير مسموح/);
});

test('saving edits without a replacement file never uploads or rewrites storage fields', async () => {
  const fx = await mountEdit({ fields: { title: '  عنوان محدث  ' } });
  assert.equal(fx.uploads.length, 0);
  assert.equal(fx.removes.length, 0);
  assert.deepEqual(fx.events, ['update']);
  const update = fx.operations.find(entry => entry.ops.some(op => op[0] === 'update'));
  const payload = update.ops.find(op => op[0] === 'update')[1];
  assert.equal(payload.title, 'عنوان محدث');
  assert.equal(payload.storage_path, undefined);
  assert.equal(payload.file_name, undefined);
  assert.equal(payload.file_sha256, undefined);
  assert.equal(payload.audience, undefined);
  assert.equal(update.ops.some(op => op[0] === 'eq' && op[1] === 'storage_path'), false);
  assert.equal(fx.selected.storage_path, 'cours/uuid-old-lesson.pdf');
  assert.equal(fx.hidden, 1);
  assert.equal(fx.loaded, 1);
  assert.match(fx.messages.at(-1).text, /لم يُغيَّر الملف المرفوع ولا رابط تخزينه/);
  assert.equal(fx.button.disabled, false);
});

test('replacing a library file uploads first, updates the scoped row, then removes the old file', async () => {
  const file = { name: 'new lesson.pdf', type: 'application/pdf', size: 2048 };
  const fx = await mountEdit({ fields: { title: 'نسخة جديدة' }, replacement: file });
  assert.deepEqual(fx.events, ['duplicate-check', 'upload', 'update', 'remove']);
  assert.equal(fx.uploads.length, 1);
  assert.equal(fx.uploads[0].bucket, 'site-content');
  assert.match(fx.uploads[0].path, /^cours\/[0-9a-f-]{36}-new-lesson\.pdf$/);
  assert.equal(fx.uploads[0].body, file);
  assert.deepEqual(JSON.parse(JSON.stringify(fx.uploads[0].opts)), { contentType: 'application/pdf', upsert: false });
  const duplicate = fx.operations.find(entry => entry.ops.some(op => op[0] === 'select'));
  assert.ok(duplicate.ops.some(op => op[0] === 'eq' && op[1] === 'file_sha256' && op[2] === fileHash));
  assert.ok(duplicate.ops.some(op => op[0] === 'neq' && op[1] === 'id' && op[2] === 'resource-1'));
  const update = fx.operations.find(entry => entry.ops.some(op => op[0] === 'update'));
  const payload = update.ops.find(op => op[0] === 'update')[1];
  assert.equal(payload.title, 'نسخة جديدة');
  assert.equal(payload.storage_path, fx.uploads[0].path);
  assert.equal(payload.file_sha256, fileHash);
  assert.equal(payload.file_name, 'new lesson.pdf');
  assert.equal(payload.mime_type, 'application/pdf');
  assert.equal(payload.size_bytes, 2048);
  assert.equal(payload.audience, undefined);
  assert.ok(update.ops.some(op => op[0] === 'eq' && op[1] === 'id' && op[2] === 'resource-1'));
  assert.ok(update.ops.some(op => op[0] === 'eq' && op[1] === 'is_deleted' && op[2] === false));
  assert.ok(update.ops.some(op => op[0] === 'eq' && op[1] === 'storage_path' && op[2] === 'cours/uuid-old-lesson.pdf'));
  assert.deepEqual(fx.removes, [{ bucket: 'site-content', paths: ['cours/uuid-old-lesson.pdf'] }]);
  assert.equal(fx.selected.storage_path, fx.uploads[0].path);
  assert.equal(fx.hidden, 1);
  assert.equal(fx.loaded, 1);
  assert.match(fx.messages.at(-1).text, /تم استبدال ملف المورد/);
});

test('replacing a private teacher document stays in the private bucket and keeps its audience', async () => {
  const teacherItem = {
    id: 'resource-2', title: 'وثيقة الأستاذ', category: 'documents', audience: 'teacher',
    language: 'arabe', study_level: '1BAC', study_track: '1BACSE',
    file_name: 'old.pdf', mime_type: 'application/pdf', size_bytes: 100,
    storage_path: 'private/documents/old-document.pdf', file_sha256: 'c'.repeat(64), is_deleted: false
  };
  const fx = await mountEdit({ item: teacherItem, replacement: { name: 'new-guide.pdf', type: 'application/pdf', size: 512 } });
  assert.deepEqual(fx.events, ['duplicate-check', 'upload', 'update', 'remove']);
  assert.equal(fx.uploads[0].bucket, 'teacher-content-private');
  assert.match(fx.uploads[0].path, /^private\/documents\/[0-9a-f-]{36}-new-guide\.pdf$/);
  const update = fx.operations.find(entry => entry.ops.some(op => op[0] === 'update'));
  const payload = update.ops.find(op => op[0] === 'update')[1];
  assert.equal(payload.audience, undefined);
  assert.equal(fx.removes[0].bucket, 'teacher-content-private');
  assert.deepEqual(fx.removes[0].paths, ['private/documents/old-document.pdf']);
});

test('duplicate files and invalid HTML replacements are rejected before any storage write', async () => {
  const duplicate = await mountEdit({ replacement: { name: 'copy.pdf', type: 'application/pdf', size: 1024 }, duplicate: true });
  assert.deepEqual(duplicate.events, ['duplicate-check']);
  assert.equal(duplicate.uploads.length, 0);
  assert.equal(duplicate.removes.length, 0);
  assert.equal(duplicate.selected.storage_path, 'cours/uuid-old-lesson.pdf');
  assert.match(duplicate.messages.at(-1).text, /منشور مسبقاً/);
  assert.equal(duplicate.messages.at(-1).kind, 'error');

  const invalidHtml = await mountEdit({ replacement: { name: 'lesson.html', type: 'text/html', size: 1024 } });
  assert.deepEqual(invalidHtml.events, []);
  assert.equal(invalidHtml.uploads.length, 0);
  assert.match(invalidHtml.messages.at(-1).text, /HTML التفاعلية/);

  const invalidType = await mountEdit({ replacement: { name: 'virus.exe', type: 'application/x-msdownload', size: 1024 } });
  assert.deepEqual(invalidType.events, []);
  assert.equal(invalidType.uploads.length, 0);
  assert.match(invalidType.messages.at(-1).text, /نوع الملف غير مسموح/);
});

test('failed or stale replacements clean up only the new upload and leave the original file intact', async () => {
  const failed = await mountEdit({ replacement: { name: 'new.pdf', type: 'application/pdf', size: 512 }, updateError: new Error('Fixture update failure') });
  assert.deepEqual(failed.events, ['duplicate-check', 'upload', 'update', 'remove']);
  assert.deepEqual(failed.removes, [{ bucket: 'site-content', paths: [failed.uploads[0].path] }]);
  assert.equal(failed.selected.storage_path, 'cours/uuid-old-lesson.pdf');
  assert.equal(failed.hidden, 0);
  assert.match(failed.messages.at(-1).text, /Fixture update failure/);

  const missing = await mountEdit({ replacement: { name: 'new.pdf', type: 'application/pdf', size: 512 }, missingRow: true });
  assert.deepEqual(missing.events, ['duplicate-check', 'upload', 'update', 'remove']);
  assert.deepEqual(missing.removes, [{ bucket: 'site-content', paths: [missing.uploads[0].path] }]);
  assert.match(missing.messages.at(-1).text, /لم يتم العثور على المورد/);

  const stale = await mountEdit({ replacement: { name: 'new.pdf', type: 'application/pdf', size: 512 }, staleAfterUpload: true });
  assert.deepEqual(stale.events, ['duplicate-check', 'upload', 'remove']);
  assert.deepEqual(stale.removes, [{ bucket: 'site-content', paths: [stale.uploads[0].path] }]);
  assert.equal(stale.selected.storage_path, 'cours/uuid-old-lesson.pdf');
  assert.equal(stale.hidden, 0);
  assert.equal(stale.messages.length, 1, 'stale sessions only show the in-progress status, never a result or error');
  assert.equal(stale.messages[0].kind, undefined);
  assert.match(stale.messages[0].text, /جارٍ رفع الملف البديل/);
});

test('failure to delete the old file after a successful update keeps the new file and reports a warning', async () => {
  const fx = await mountEdit({ replacement: { name: 'new.pdf', type: 'application/pdf', size: 512 }, removeOldError: new Error('Storage delete failed') });
  assert.deepEqual(fx.events, ['duplicate-check', 'upload', 'update', 'remove']);
  assert.deepEqual(fx.removes, [{ bucket: 'site-content', paths: ['cours/uuid-old-lesson.pdf'] }]);
  assert.equal(fx.selected.storage_path, fx.uploads[0].path);
  assert.equal(fx.hidden, 1);
  assert.equal(fx.loaded, 1);
  assert.match(fx.messages.at(-1).text, /تعذر حذف الملف القديم/);
  assert.equal(fx.messages.at(-1).kind, 'error');
});
