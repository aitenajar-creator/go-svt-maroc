const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'student-platform.js'), 'utf8');

test('all transient student workspace filters reset when a different profile is loaded', () => {
  const start = source.indexOf('if(nextKey!==key){dispose();key=nextKey;');
  const end = source.indexOf('exams=window.GoSVTPlatformExams.create', start);
  assert.ok(start >= 0, 'profile initialization block exists');
  assert.ok(end > start, 'profile initialization finishes before exam workspace creation');
  const profileInitialization = source.slice(start, end);

  for (const reset of [
    "query='';",
    "type='all';",
    "language='all';",
    "completion='all';",
    "quizLanguage='all';",
    "year='all';",
    "examLanguage='all';",
    "planFilter='today';"
  ]) {
    assert.ok(profileInitialization.includes(reset), `expected profile switch to apply ${reset}`);
  }
});
