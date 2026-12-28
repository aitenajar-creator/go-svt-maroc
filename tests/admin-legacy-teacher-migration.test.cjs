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
  assert.match(migration, /crypto\.subtle\.digest\('SHA-256'/);
  assert.match(migration, /createSignedUrl\(privatePath,\s*60\)/);
  assert.match(migration, /privateResponse\.arrayBuffer\(\)/);
  assert.match(migration, /privateHash\s*!==\s*sourceHash/);
  assert.match(migration, /privateBytes\.byteLength\s*!==\s*sourceBytes\.byteLength/);
});

test('legacy teacher copy updates metadata only after verification', () => {
  const verified = migration.indexOf('privateHash !== sourceHash');
  const update = migration.indexOf(".update({ storage_path: privatePath, file_sha256: sourceHash })");
  assert.ok(verified >= 0 && update > verified);
  assert.match(migration, /\.eq\('storage_path',\s*item\.storage_path\)/);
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
