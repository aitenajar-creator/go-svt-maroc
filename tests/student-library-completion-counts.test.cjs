const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const source = fs.readFileSync(new URL('../student-platform.js', import.meta.url), 'utf8');

test('library completion counters reflect the active type, language and search filters', () => {
  const library = source.match(/function library\\(\\)\\{[\\s\\S]*?\\n  function labs\\(\\)/)?.[0];
  assert.ok(library, 'library view should be present');
  assert.match(library, /const base=available\\(\\)[\\s\\S]*?language===language[\\s\\S]*?D\\.matchesSearch/);
  assert.match(library, /doneCount=base\\.filter\\(completed\\)\\.length/);
  assert.match(library, /pendingCount=base\\.length-doneCount/);
  assert.match(library, /كل الحالات \\(\\\'+base\\.length\\\'+\\)/);
  assert.match(library, /غير المنجزة \\(\\\'+pendingCount\\\'+\\)/);
  assert.match(library, /المنجزة \\(\\\'+doneCount\\\'+\\)/);
  assert.match(library, /const list=base\\.filter\\(r=>completion===\\'all\\'/);
});
