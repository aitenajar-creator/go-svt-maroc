const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { root } = require('./helpers.cjs');

const source = fs.readFileSync(path.join(root, 'student-space.js'), 'utf8');
const start = source.indexOf('async function renderManagerStudentRegistry(container)');
const end = source.indexOf('function renderStudentSpace()', start);
const registry = source.slice(start, end);

test('Masahati directory exposes newest, oldest and alphabetical sorting', () => {
  assert.ok(registry.includes('id="gs-manager-sort"'));
  assert.ok(registry.includes('value="newest"'));
  assert.ok(registry.includes('value="oldest"'));
  assert.ok(registry.includes('value="name"'));
  assert.ok(registry.includes("container.querySelector('#gs-manager-sort').addEventListener('change',render)"));
});

test('directory sorting is local, stable in source data, and handles missing registration dates', () => {
  assert.ok(registry.includes('const rows=students.filter('));
  assert.ok(registry.includes('rows.sort((a,b)=>'));
  assert.ok(registry.includes('new Intl.Collator(fr?\'fr\':\'ar\''));
  assert.ok(registry.includes('if(!validA) return 1;'));
  assert.ok(registry.includes('if(!validB) return -1;'));
  assert.ok(registry.includes("return sortBy==='oldest'?timeA-timeB:timeB-timeA;"));
});
