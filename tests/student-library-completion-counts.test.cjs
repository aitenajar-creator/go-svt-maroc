const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'student-platform.js'), 'utf8');

test('library completion counters reflect active type, language and search filters', () => {
  const library = source.slice(source.indexOf('function library()'), source.indexOf('function labs()'));
  assert.ok(library.length > 0, 'library view should be present');
  assert.match(library, /const base=available\\(\\)[\\s\\S]*?language===language[\\s\\S]*?D\\.matchesSearch/);
  assert.match(library, /doneCount=base\\.filter\\(completed\\)\\.length/);
  assert.match(library, /pendingCount=base\\.length-doneCount/);
  assert.ok(library.includes("كل الحالات ('+base.length+')"));
  assert.ok(library.includes("غير المنجزة ('+pendingCount+')"));
  assert.ok(library.includes("المنجزة ('+doneCount+')"));
  assert.match(library, /const list=base\\.filter\\(r=>completion===/);
});
