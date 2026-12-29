'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'student-space.js'), 'utf8');
const start = source.indexOf('function renderTeacherContentLibrary(');
const end = source.indexOf('function renderStudentSpace()', start);
assert.ok(start >= 0 && end > start, 'teacher library renderer must exist before the student-space renderer');
const renderer = source.slice(start, end);

test('teacher library queries only teacher/shared, non-deleted metadata', () => {
  assert.match(renderer, /\.in\('audience',\s*\['teacher',\s*'shared'\]\)/);
  assert.match(renderer, /\.eq\('is_deleted',\s*false\)/);
  assert.match(renderer, /\['teacher',\s*'shared'\]\.includes\(item\.audience\)/);
});

test('teacher-only files require the private bucket and a short-lived signed URL', () => {
  assert.match(renderer, /item\.audience\s*===\s*'teacher'\s*&&\s*String\(item\.storage_path\s*\|\|\s*''\)\.startsWith\('private\/'\)/);
  assert.match(renderer, /from\('teacher-content-private'\)\s*\.createSignedUrl\(item\.storage_path,\s*60/);
  assert.match(renderer, /sessionIsCurrent\(\)/);
});

test('private signed links are minted only after the teacher clicks open', () => {
  const click = renderer.indexOf("open.addEventListener('click', async () => {");
  const signed = renderer.indexOf(".createSignedUrl(item.storage_path, 60", click);
  const navigate = renderer.indexOf("window.location.assign(url)", click);
  assert.ok(click >= 0 && signed > click && navigate > signed);
  assert.match(renderer.slice(click, navigate), /sessionIsCurrent\(\)/);
});

test('public object URLs are created only for shared resources', () => {
  assert.match(renderer, /item\.audience\s*===\s*'shared'\s*&&\s*item\.storage_path/);
  assert.match(renderer, /from\('site-content'\)\.getPublicUrl/);
  assert.match(renderer, /ملف قديم في مسار التخزين العام/);
});
