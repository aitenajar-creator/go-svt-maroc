const test=require('node:test');
const assert=require('node:assert/strict');
const {source}=require('./helpers.cjs');

test('lesson completion resolves normalized catalog paths before writing progress',()=>{
  const code=source('student-space.js');
  const start=code.indexOf('function markLessonComplete(lessonId)');
  const end=code.indexOf('// Réaffiche l\'espace élève',start);
  assert.ok(start>=0&&end>start,'markLessonComplete should be defined');
  const block=code.slice(start,end);
  assert.match(block,/const normalized = normalizeItemKey\(lessonId\)/);
  assert.match(block,/candidates = \[normalized, String\(lessonId/);
  assert.match(block,/Object\.prototype\.hasOwnProperty\.call\(lessons, candidate\)/);
});

test('completion button reports an error instead of confirming when persistence is rejected',()=>{
  const code=source('student-platform.js');
  const line=code.split('\n').find(item=>item.includes("action==='complete'"));
  assert.ok(line,'complete action should exist');
  assert.match(line,/const saved=window\.StudentSpace\?\.markLessonComplete\?\.\(trackingKey\(r\)\)/);
  assert.match(line,/if\(!saved\)throw new Error/);
  assert.ok(line.indexOf('if(!saved)throw')<line.indexOf("button.textContent='✓"), 'success UI must follow the persistence check');
});

test('molecular laboratory binds its keyboard controls once per canvas',()=>{
  const code=source('student-molecular-lab.js');
  assert.equal((code.match(/canvas\.addEventListener\('keydown'/g)||[]).length,1);
  assert.equal((code.match(/function changeModel\(model\)/g)||[]).length,1);
});

test('teacher workspace shows sign-in failures in the visible login area',()=>{
  const code=source('teacher-school.js');
  const line=code.split('\n').find(item=>item.startsWith('const msg='));
  assert.ok(line,'message helper should exist');
  assert.match(line,/loginVisible=!\$\('ts-login'\)\.hidden/);
  assert.match(line,/loginVisible\?'ts-login-message':'ts-message'/);
  assert.match(code,/\$\('ts-login-message'\)\.textContent='';/);
});

test('teacher score totals count only assessments belonging to the active assignment',()=>{
  const code=source('teacher-school.js');
  const start=code.indexOf('async function loadAssessments(');
  const end=code.indexOf('\n}',start);
  assert.ok(start>=0&&end>start,'assessment loader should exist');
  const loader=code.slice(start,end);
  assert.match(loader,/const assessmentIds=state\.assessments\.map\(x=>x\.id\)/);
  assert.ok(loader.includes(".in('assessment_id',assessmentIds)"));
  assert.ok(loader.indexOf('assessmentIds.length')<loader.indexOf("from('school_assessment_scores')"),
    'an empty assignment must not issue an unscoped score count query');
  assert.ok(!loader.includes("select('id',{count:'exact',head:true}).eq('school_id',a.school_id);"),
    'score count must not be scoped by school alone');
});
