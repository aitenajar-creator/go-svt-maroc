const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'student-platform.js'), 'utf8');

test('study planner exposes completed and pending task filters', () => {
  const start = source.indexOf('function planner()');
  const end = source.indexOf('function notes()', start);
  const planner = source.slice(start, end);
  assert.ok(planner.length > 0, 'planner view should be present');
  assert.ok(planner.includes("planFilter==='completed'?x.done:!x.done"));
  assert.ok(planner.includes("['pending','غير المكتملة ('+pending+')']"));
  assert.ok(planner.includes("['completed','المكتملة ('+done+')']"));
  assert.ok(planner.includes("const done=all.filter(x=>x.done).length,pending=all.length-done"));
});
