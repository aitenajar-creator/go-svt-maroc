'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const admin = fs.readFileSync(path.join(__dirname, '..', 'admin.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
const start = admin.indexOf('const STATIC_TEACHER_FICHES = [');
const end = admin.indexOf('async function importLegacyStaticFiches(', start);
assert.ok(start >= 0 && end > start, 'static teacher fiche source registry and importer must exist');
const registry = admin.slice(start, end);
const importStart = end;
const importEnd = admin.indexOf('async function removeResource(', importStart);
assert.ok(importEnd > importStart, 'static teacher fiche importer must end before resource deletion');
const importer = admin.slice(importStart, importEnd);

test('static teacher fiche registry contains all six verified source files and expected byte sizes', () => {
  assert.equal((registry.match(/path:"fiches\\//g) || []).length, 6);
  for (const size of [70985, 667403, 646688, 559465, 536968, 790368]) {
    assert.ok(registry.includes('bytes:' + size));
  }
});

test('static teacher fiche import uses a pinned public source and checks source size and SHA-256', () => {
  assert.match(importer, /raw\.githubusercontent\.com\/aitenajar-creator\/go-svt-maroc\/4283dcfe574c486bfa5cdeb6fd71724f94ed8969/);
  assert.match(importer, /fetch\(sourceUrl, \{ cache: 'no-store', credentials: 'omit' \}\)/);
  assert.match(importer, /sourceBytes\.byteLength !== file\.bytes/);
  assert.match(importer, /subtle\.digest\('SHA-256'/);
});

test('private copies are verified through signed download before teacher metadata is inserted', () => {
  const verify = importer.indexOf('await hashBytes(privateBytes) !== sourceHash');
  const insert = importer.indexOf(".insert({", verify);
  assert.ok(verify >= 0 && insert > verify);
  assert.match(importer, /from\('teacher-content-private'\)/);
  assert.match(importer, /createSignedUrl\(privatePath, 60\)/);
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
  assert.match(html, /admin\\.js\\?v=20261228-static-fiches-import-v1/);
});
