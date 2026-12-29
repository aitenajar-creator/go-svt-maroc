'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const admin = fs.readFileSync(path.join(__dirname, '..', 'admin.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
const store = fs.readFileSync(path.join(__dirname, '..', 'student-platform-store.js'), 'utf8');
const platform = fs.readFileSync(path.join(__dirname, '..', 'student-platform.js'), 'utf8');
const start = admin.indexOf('const STATIC_TEACHER_FICHES = [');
const end = admin.indexOf('async function importLegacyStaticFiches(', start);
assert.ok(start >= 0 && end > start, 'static teacher fiche source registry and importer must exist');
const registry = admin.slice(start, end);
const importStart = end;
const importEnd = admin.indexOf('async function removeResource(', importStart);
assert.ok(importEnd > importStart, 'static teacher fiche importer must end before resource deletion');
const importer = admin.slice(importStart, importEnd);

test('static teacher fiche registry contains all six verified source files and expected byte sizes', () => {
  assert.equal(registry.split('path:"fiches/').length - 1, 6);
  for (const size of [70985, 667403, 646688, 559465, 536968, 790368]) {
    assert.ok(registry.includes('bytes:' + size));
  }
});

const safeNameStart = admin.indexOf('function safeName(');
const safeNameEnd = admin.indexOf('\n  function ', safeNameStart + 10);
assert.ok(safeNameStart >= 0 && safeNameEnd > safeNameStart, 'storage object filename sanitizer must exist');
const safeNameContext = {};
vm.runInNewContext(admin.slice(safeNameStart, safeNameEnd) + '\nglobalThis.safeName = safeName;', safeNameContext);

test('teacher fiche storage object keys transliterate accented French filenames to ASCII safely', () => {
  const names = [
    "FICHE D'Expérience 1bacS-Exp-option français.docx",
    'Fiche pédagogique svt 2bac unite 1 2023 2024.pdf',
    'Fiche pédagogique 2027.pdf'
  ];
  for (const name of names) {
    const safe = safeNameContext.safeName(name);
    assert.match(safe, /^[A-Za-z0-9._-]+$/);
    assert.ok(!safe.includes('..'));
  }
  assert.equal(safeNameContext.safeName(names[0]), 'FICHE-D-Experience-1bacS-Exp-option-francais.docx');
  assert.equal(safeNameContext.safeName(names[1]), 'Fiche-pedagogique-svt-2bac-unite-1-2023-2024.pdf');
});

test('static teacher fiche import uses a pinned public source and checks source size and SHA-256', () => {
  assert.match(importer, /raw\.githubusercontent\.com\/aitenajar-creator\/go-svt-maroc\/4283dcfe574c486bfa5cdeb6fd71724f94ed8969/);
  assert.match(importer, /fetch\(sourceUrl, \{ cache: 'no-store', credentials: 'omit' \}\)/);
  assert.match(importer, /sourceBytes\.byteLength !== file\.bytes/);
  assert.match(importer, /subtle\.digest\('SHA-256'/);
});

test('new private copies are verified by the shared verifier before teacher metadata is inserted', () => {
  const verify = importer.indexOf('await verifyPrivateStoredObject({');
  const insert = importer.indexOf(".insert({", verify);
  assert.ok(verify >= 0 && insert > verify);
  assert.match(importer, /from\('teacher-content-private'\)/);
  assert.match(admin, /createSignedUrl\(path, 60\)/);
  assert.match(importer, /category: 'fiches'/);
  assert.match(importer, /audience: 'teacher'/);
  assert.match(importer, /created_by: userId/);
});

test('static import never deletes or overwrites the original GitHub files', () => {
  assert.match(importer, /upsert: false/);
  assert.doesNotMatch(importer, /from\('site-content'\)\.remove/);
  assert.match(importer, /لن تُحذف الملفات الأصلية من المستودع العام أو من تاريخ Git/);
});

test('admin panel exposes the static fiche migration action and status', () => {
  assert.match(html, /id="import-static-fiches"/);
  assert.match(html, /id="static-fiches-migration-status"/);
  assert.match(admin, /import-static-fiches'\)\.addEventListener/);
  assert.ok(admin.includes("migrate.textContent = 'ترحيل إلى المكتبة الخاصة والتحقق'"));
  assert.ok(admin.includes('مكتبة الأستاذ الخاصة ويتحقق من حجمها وبصمة SHA-256'));
  assert.ok(!admin.includes("migrate.textContent = 'نسخ إلى التخزين الخاص والتحقق'"));
  assert.ok(html.includes('admin.js?v=20261229-private-library-migration-label-v1'));
});


const verifierStart = admin.indexOf('async function verifyPrivateStoredObject');
const verifierEnd = admin.indexOf('async function migrateLegacyTeacherResource', verifierStart);
const verifierSource = admin.slice(verifierStart, verifierEnd);
assert.ok(verifierStart >= 0 && verifierEnd > verifierStart, 'shared private object verifier must exist');
const verifierContext = { fetch: async () => { throw new Error('unexpected global fetch'); } };
vm.runInNewContext(verifierSource + '\nglobalThis.verifyPrivateStoredObject = verifyPrivateStoredObject;', verifierContext);
const verifyPrivateStoredObject = verifierContext.verifyPrivateStoredObject;
const testBytes = Uint8Array.from([71, 79, 83, 86, 84]);
const testHash = Buffer.from(testBytes).toString('hex');
const makeBucket = ({ signedUrl = 'https://storage.example/signed', signedError = null, onSign = null } = {}) => ({
  createSignedUrl: async (path, ttl) => {
    assert.equal(path, 'private/test.pdf');
    assert.equal(ttl, 60);
    if (onSign) onSign();
    return { data: { signedUrl }, error: signedError };
  }
});
const makeResponse = (bytes = testBytes, ok = true, status = 200) => ({
  ok, status,
  arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
});
const hashTestBytes = async bytes => Buffer.from(bytes).toString('hex');

test('private object verifier accepts an existing object only when size and SHA-256 match', async () => {
  const result = await verifyPrivateStoredObject({
    bucket: makeBucket(), path: 'private/test.pdf', expectedSize: testBytes.length,
    expectedHash: testHash, sessionIsCurrent: () => true, hashBytes: hashTestBytes,
    fetchImpl: async url => { assert.ok(url.startsWith('https://')); return makeResponse(); }
  });
  assert.equal(result.sizeBytes, testBytes.length);
  assert.equal(result.sha256, testHash);
});

test('private object verifier rejects a missing object', async () => {
  await assert.rejects(() => verifyPrivateStoredObject({
    bucket: makeBucket(), path: 'private/test.pdf', expectedSize: testBytes.length,
    expectedHash: testHash, sessionIsCurrent: () => true, hashBytes: hashTestBytes,
    fetchImpl: async () => makeResponse(testBytes, false, 404)
  }), /HTTP 404/);
});

test('private object verifier rejects a corrupted object even when its path exists', async () => {
  const corrupt = Uint8Array.from([1, 2, 3, 4, 5]);
  await assert.rejects(() => verifyPrivateStoredObject({
    bucket: makeBucket(), path: 'private/test.pdf', expectedSize: testBytes.length,
    expectedHash: testHash, sessionIsCurrent: () => true, hashBytes: hashTestBytes,
    fetchImpl: async () => makeResponse(corrupt)
  }), /بصمة النسخة الخاصة/);
});

test('private object verifier rejects a size mismatch', async () => {
  const short = Uint8Array.from([1, 2]);
  await assert.rejects(() => verifyPrivateStoredObject({
    bucket: makeBucket(), path: 'private/test.pdf', expectedSize: testBytes.length,
    expectedHash: Buffer.from(short).toString('hex'), sessionIsCurrent: () => true,
    hashBytes: hashTestBytes, fetchImpl: async () => makeResponse(short)
  }), /حجم النسخة الخاصة/);
});

test('private object verifier stops when the admin session changes while signing', async () => {
  let current = true;
  await assert.rejects(() => verifyPrivateStoredObject({
    bucket: makeBucket({ onSign: () => { current = false; } }),
    path: 'private/test.pdf', expectedSize: testBytes.length, expectedHash: testHash,
    sessionIsCurrent: () => current, hashBytes: hashTestBytes,
    fetchImpl: async () => { throw new Error('fetch must not run'); }
  }), /انتهت جلسة المدير/);
});

test('private object verifier stops when the admin session changes during download', async () => {
  let current = true;
  await assert.rejects(() => verifyPrivateStoredObject({
    bucket: makeBucket(), path: 'private/test.pdf', expectedSize: testBytes.length,
    expectedHash: testHash, sessionIsCurrent: () => current, hashBytes: hashTestBytes,
    fetchImpl: async () => { current = false; return makeResponse(); }
  }), /انتهت جلسة المدير/);
});

test('private object verifier reports signed URL and network failures without accepting the object', async () => {
  await assert.rejects(() => verifyPrivateStoredObject({
    bucket: makeBucket({ signedError: new Error('signed URL denied') }),
    path: 'private/test.pdf', expectedSize: testBytes.length, expectedHash: testHash,
    sessionIsCurrent: () => true, hashBytes: hashTestBytes,
    fetchImpl: async () => makeResponse()
  }), /signed URL denied/);
  await assert.rejects(() => verifyPrivateStoredObject({
    bucket: makeBucket(), path: 'private/test.pdf', expectedSize: testBytes.length,
    expectedHash: testHash, sessionIsCurrent: () => true, hashBytes: hashTestBytes,
    fetchImpl: async () => { throw new Error('network offline'); }
  }), /network offline/);
});

test('static importer validates an existing private duplicate before incrementing skipped', () => {
  assert.match(importer, /const verifiedExisting = await verifyPrivateStoredObject/);
  assert.match(importer, /expectedSize: existing\.size_bytes == null \? sourceBytes\.byteLength : existing\.size_bytes/);
  assert.match(importer, /expectedHash: existing\.file_sha256 \|\| sourceHash/);
  assert.match(importer, /if \(verifiedExisting\.sizeBytes !== sourceBytes\.byteLength \|\| verifiedExisting\.sha256 !== sourceHash\)/);
  assert.ok(importer.indexOf('await verifyPrivateStoredObject') < importer.indexOf('skipped++;'));
});

test('both migration paths revalidate the same admin session around asynchronous storage steps', () => {
  const legacyStart = admin.indexOf('async function migrateLegacyTeacherResource');
  const legacyEnd = admin.indexOf('const STATIC_TEACHER_FICHES', legacyStart);
  const legacy = admin.slice(legacyStart, legacyEnd);
  assert.match(legacy, /const sessionGeneration = adminSessionGeneration/);
  assert.match(legacy, /assertSession\(\);[\s\S]*?\.upload\(/);
  assert.match(legacy, /await verifyPrivateStoredObject\(/);
  assert.match(legacy, /assertSession\(\);[\s\S]*?\.update\(/);
  assert.match(importer, /if \(!sessionIsCurrent\(\)\) throw new Error\('انتهت جلسة المدير أثناء جلب المصدر/);
  assert.match(importer, /if \(!sessionIsCurrent\(\)\) throw new Error\('تغيرت جلسة المدير قبل رفع الملف/);
  assert.match(importer, /if \(!sessionIsCurrent\(\)\) throw new Error\('تغيرت جلسة المدير قبل حفظ بيانات الملف/);
});

test('a failed import only attempts cleanup for a confirmed newly uploaded uncommitted private object', () => {
  assert.ok(importer.includes('else if (metadataAttempted)'));
  assert.ok(importer.includes('تحقق من سجل المكتبة والمسار'));
  assert.ok(importer.includes('.remove([privatePath])'));
  assert.match(importer, /upsert: false/);
});


test('storage upload MIME is inferred from PDF and DOCX extensions when the source reports octet-stream', () => {
  const mimeStart = admin.indexOf('function supportedStorageMime(');
  const mimeEnd = admin.indexOf('\n  function ', mimeStart + 10);
  assert.ok(mimeStart >= 0 && mimeEnd > mimeStart, 'shared MIME resolver must exist');
  const resolverSource = admin.slice(mimeStart, mimeEnd);
  const context = {};
  vm.runInNewContext(resolverSource + '\nglobalThis.supportedStorageMime = supportedStorageMime;', context);
  assert.equal(context.supportedStorageMime('lesson.pdf', 'application/octet-stream', 'application/octet-stream'), 'application/pdf');
  assert.equal(context.supportedStorageMime('fiche.DOCX', 'application/octet-stream', 'application/octet-stream'), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  assert.equal(context.supportedStorageMime('image.webp', 'image/webp', 'application/octet-stream'), 'image/webp');
});

test('both teacher migration flows upload a Blob explicitly typed from the filename', () => {
  const legacyStart = admin.indexOf('async function migrateLegacyTeacherResource');
  const legacyEnd = admin.indexOf('const STATIC_TEACHER_FICHES', legacyStart);
  const legacy = admin.slice(legacyStart, legacyEnd);
  assert.match(legacy, /supportedStorageMime\(item\.file_name \|\| item\.title, item\.mime_type, sourceBlob\.type\)/);
  assert.match(legacy, /new Blob\(\[sourceBytes\], \{ type: uploadMime \}\)/);
  assert.match(legacy, /\.upload\(privatePath, uploadBlob, \{[\s\S]*?contentType: uploadMime/);
  assert.match(importer, /supportedStorageMime\(file\.name, file\.mime, sourceBlob\.type\)/);
  assert.match(importer, /new Blob\(\[sourceBytes\], \{ type: uploadMime \}\)/);
  assert.match(importer, /\.upload\(privatePath, uploadBlob, \{ contentType: uploadMime, upsert: false \}\)/);
});


test('admin navigation exposes direct interactive assessment entry and list/results anchors', () => {
  assert.match(html, /data-admin-tab="learning-platform-admin-panel"[^>]*>الاختبارات التفاعلية</);
  assert.match(html, /href="#learning-assessment-form">إنشاء اختبار إلكتروني</);
  assert.match(html, /href="#learning-assessments-list">الاختبارات المحفوظة ومراجعتها</);
  assert.match(html, /href="#learning-results-list">نتائج التلاميذ</);
});

test('library exposes direct documents and student resources filters without mutating stored records', () => {
  assert.match(html, /data-library-category-filter="documents">وثائق الأستاذ</);
  assert.match(html, /data-library-category-filter="ressources">موارد التلميذ</);
  assert.match(admin, /data-library-category-filter/);
  assert.match(admin, /resource-category-filter'\)\.value = button\.dataset\.libraryCategoryFilter/);
});

test('new uploads enforce the agreed audience for teacher documents, student resources, and shared miscellaneous content', () => {
  assert.match(html, /id="audience-guidance"/);
  assert.match(admin, /fiches: 'teacher', documents: 'teacher', ressources: 'student', divers: 'shared'/);
  assert.match(admin, /requiredAudience && audience !== requiredAudience/);
  assert.match(admin, /\$\('category'\)\.addEventListener\('change'/);
});

test('admin JavaScript cache version changes when the navigation update is introduced', () => {
  assert.match(html, /admin\.js\?v=20261229-private-library-migration-label-v1/);
});

test('library flags legacy audience mismatches for manual review and never auto-corrects records', () => {
  assert.match(admin, /const expectedAudience = \(\{ fiches: 'teacher', documents: 'teacher', ressources: 'student', divers: 'shared' \}\)\[item\.category\]/);
  assert.match(admin, /لم نغيّر بياناته؛ يلزم التحقق من محتواه قبل أي تعديل/);
});


test('standalone HTML exercises are accepted as student-only uploads in exercise or exam categories', () => {
  assert.ok(html.includes('accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.jpg,.jpeg,.png,.webp,.html,.htm"'));
  assert.ok(html.includes('id="resource-html-preview"'));
  assert.ok(admin.includes('MAX_INTERACTIVE_HTML_SIZE = 10 * 1024 * 1024'));
  assert.ok(admin.includes("isInteractiveHtml && !['exercices','examens'].includes"));
  assert.ok(admin.includes("isInteractiveHtml && $('audience').value !== 'student'"));
  assert.ok(admin.includes('contentType: storedMimeType'));
});

test('uploaded standalone HTML is marked and rendered in a sandboxed student iframe', () => {
  assert.ok(store.includes('mime_type,storage_path'));
  assert.ok(store.includes('is_interactive_html:'));
  assert.ok(platform.includes('sandbox="allow-scripts allow-forms allow-modals allow-downloads"'));
  assert.ok(platform.includes('HTML تفاعلي'));
  assert.ok(!platform.includes('فتح التمرين في صفحة مستقلة'));
  assert.ok(!platform.includes('target="_blank" rel="noopener noreferrer"'));
  assert.ok(platform.includes("action==='reload-html'"));
});
