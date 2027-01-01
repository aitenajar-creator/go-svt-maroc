const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'student-platform.js'), 'utf8');

test('learning path reports real resource counts from the active student catalog', () => {
  const start = source.indexOf('  function resourceCoverage(){');
  const end = source.indexOf('  function learning(){', start);
  assert.ok(start >= 0 && end > start, 'resource coverage helper exists before the learning view');
  const helper = source.slice(start, end);
  assert.ok(helper.includes('const resources=available();'), 'counts use resources already filtered for the active profile');
  assert.ok(!helper.includes("'fiches'"), 'teacher-only fiches are not advertised as student resources');
  assert.ok(!helper.includes('بطاقات المراجعة'), 'teacher-only fiche category is absent from student coverage');
  for (const type of ['cours', 'private', 'exercices', 'resumes', 'quiz', 'examens']) {
    assert.ok(helper.includes("'" + type + "'"), `coverage includes the ${type} resource category`);
  }
  assert.ok(helper.includes("resources.filter(r=>types.includes(r.type)).length"), 'counts are derived from actual resource entries');
  const learning = source.slice(end, source.indexOf('  function filters(', end));
  assert.ok(learning.includes('+resourceCoverage()+'), 'coverage is visible in the learning path');
  assert.ok(helper.includes('const missing=categories.filter'), 'zero-resource categories are detected');
  assert.ok(helper.includes('role="status"'), 'coverage gap notice is accessible to assistive technology');
  assert.ok(helper.includes('الأعداد لا تشمل ملفات من مسالك أخرى'), 'notice makes clear that other tracks are not used to fill gaps');
});


test('uploaded HTML exams are labelled as interactive rather than PDF in the exam archive', () => {
  const start = source.indexOf('  function papers(){');
  const end = source.indexOf('  function dailyPlanSummary(', start);
  assert.ok(start >= 0 && end > start, 'exam archive renderer exists');
  const archive = source.slice(start, end);
  assert.match(archive, /r\.is_interactive_html\?'HTML تفاعلي':'PDF'/);
  assert.match(archive, /اختبار تفاعلي · '\+E\(r\.title\)/);
  assert.match(archive, /فتح الاختبار التفاعلي/);
  assert.match(archive, /اختبار HTML تفاعلي منشور من الإدارة/);
});

test('retry-mistakes strings have French and English translations', () => {
  const dictionary = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'language-system.js'), 'utf8');
  for (const key of ['تدرّب على أخطائي', 'أعد ما بقي', 'إجاباتك الصحيحة:', 'تدريب على أخطائك فقط. لا تتغير نقطتك المحفوظة.', 'تحقق من إجاباتي', 'أجب عن جميع الأسئلة أولًا.']) {
    const line = dictionary.split('\n').find(row => row.trim().startsWith('"' + key + '":'));
    assert.match(line || '', /fr:".+",en:".+"/, key);
  }
});
