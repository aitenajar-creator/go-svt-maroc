'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'admin.js'), 'utf8');
const start = source.indexOf('async function migrateLegacyTeacherResource(');
const end = source.indexOf('async function removeResource(', start);
assert.ok(start >= 0 && end > start, 'legacy teacher copy workflow must exist');
const migration = source.slice(start, end);

test('legacy teacher copy verifies source and private destination with SHA-256', () => {
  const verifierStart = source.indexOf('async function verifyPrivateStoredObject');
  const verifierEnd = source.indexOf('async function migrateLegacyTeacherResource', verifierStart);
  const verifier = source.slice(verifierStart, verifierEnd);
  assert.match(migration, /const sourceHash = await hash\(sourceBytes\)/);
  assert.match(migration, /await verifyPrivateStoredObject\(/);
  assert.match(verifier, /createSignedUrl\(path,\s*60\)/);
  assert.match(verifier, /response\.arrayBuffer\(\)/);
  assert.match(verifier, /actualHash\.toLowerCase\(\) !== String\(expectedHash\)/);
});

test('legacy teacher copy updates metadata only after verification', () => {
  const verified = migration.indexOf('await verifyPrivateStoredObject({');
  const update = migration.indexOf(".update({ storage_path: privatePath, file_sha256: sourceHash })");
  assert.ok(verified >= 0 && update > verified);
  assert.match(migration, /\.eq\('storage_path',\s*item\.storage_path\)/);
  assert.ok(migration.includes(".eq('audience', 'teacher')"));
  assert.ok(migration.includes(".eq('is_deleted', false)"));
});

test('legacy teacher copy never deletes the original public object', () => {
  assert.match(migration, /getPublicUrl\(item\.storage_path\)/);
  assert.match(migration, /احتُفظ بالنسخة الأصلية العامة دون حذف/);
  assert.doesNotMatch(migration, /from\('site-content'\)\.remove/);
  assert.doesNotMatch(migration, /remove\(\[item\.storage_path\]\)/);
});

test('only legacy teacher records receive the verified-copy action', () => {
  assert.match(source, /item\.audience\s*===\s*'teacher'\s*&&\s*!String\(item\.storage_path\s*\|\|\s*''\)\.startsWith\('private\/'\)/);
});


test('private admin file links are minted on demand instead of expiring after page load', () => {
  const loadStart = source.indexOf('async function loadResources()');
  const loadEnd = source.indexOf('function normalizeResourceSearch(', loadStart);
  const loader = source.slice(loadStart, loadEnd);
  assert.ok(loadStart >= 0 && loadEnd > loadStart);
  assert.ok(loader.includes("storageBucketFor(item) === 'teacher-content-private'"));
  assert.doesNotMatch(loader, /await resourceAccessUrl/);
  assert.ok(source.includes("open.addEventListener('click', () => openResourceItem(item, open))"));
  assert.ok(source.includes("window.open('about:blank', '_blank')"));
  assert.ok(source.includes("tab.location.replace(url)"));
});
