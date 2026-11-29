const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'student-platform.js'), 'utf8');

test('planner filter is reset when a different student profile is loaded', () => {
  const start = source.indexOf('if(nextKey!==key){dispose();key=nextKey;');
  const end = source.indexOf('exams=window.GoSVTPlatformExams.create', start);
  const profileInitialization = source.slice(start, end);
  assert.ok(profileInitialization.includes("planFilter='today';"));
});
