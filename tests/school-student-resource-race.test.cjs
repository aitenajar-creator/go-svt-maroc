const test=require('node:test');
const assert=require('node:assert/strict');
const {source}=require('./helpers.cjs');

test('student class resources discard stale reads after switching class or account',()=>{
  const code=source('school-student.js');
  const start=code.indexOf('async function loadClassResources(){');
  const end=code.indexOf('\n}\n\nfunction renderSchedule',start);
  assert(start>=0&&end>start,'resource loader exists');
  const loader=code.slice(start,end);
  assert.match(loader,/const activeClass=state\.activeClass/);
  assert.match(loader,/const classId=activeClass\.id,schoolId=activeClass\.school_id,userId=state\.user\.id/);
  assert.match(loader,/\.eq\('school_id',schoolId\)\.eq\('class_id',classId\)/);
  assert.equal((loader.match(/state\.user\?\.id!==userId\|\|state\.activeClass\?\.id!==classId/g)||[]).length,2,
    'identity is checked after the database read and after signed URL creation');
  assert.match(loader,/state\.resources=signedResources/);
});
