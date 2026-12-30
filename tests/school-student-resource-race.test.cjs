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
  assert.equal((loader.match(/resourceRequestId!==resourceLoadRequest/g)||[]).length,1,
    'identity is checked after the database read without presigning files');
  assert.match(loader,/resourceRequestId=\+\+resourceLoadRequest/);
  assert.match(loader,/state\.resources=data\|\|\[\]/);
  assert.doesNotMatch(loader,/createSignedUrl/);
  assert.ok(loader.indexOf('resourceRequestId!==resourceLoadRequest')<loader.indexOf('if(error)throw error'),
    'stale resource query failures are discarded before they can surface in the active class');
});


test('student class resources load without presigning and open fresh links on demand',()=>{
  const code=source('school-student.js');
  const start=code.indexOf('async function loadClass(){');
  const end=code.indexOf('async function loadLiveSessions(){',start);
  assert(start>=0&&end>start,'class loader exists');
  const loader=code.slice(start,end);
  assert.doesNotMatch(loader,/createSignedUrl/,'initial class load must not wait for one signing request per file');
  assert.match(loader,/resourceRequestId=\+\+resourceLoadRequest/);
  assert.match(loader,/if\(resourceRequestId===resourceLoadRequest\)state\.resources=resources\|\|\[\]/);
  const openStart=code.indexOf('async function openResourceFile(');
  const openEnd=code.indexOf('async function loadClassResources(){',openStart);
  assert.ok(openStart>=0&&openEnd>openStart,'on-demand file opener exists');
  const opener=code.slice(openStart,openEnd);
  assert.match(opener,/createSignedUrl\(r\.storage_path,600\)/);
  assert.match(code,/function openResourceTab\(\)\{const tab=window\.open\('about:blank','_blank'\)/);
  assert.match(opener,/const classId=activeClass\.id,schoolId=activeClass\.school_id,tab=openResourceTab\(\)/);
  assert.match(opener,/state\.user\?\.id!==userId\|\|state\.activeClass\?\.id!==classId\|\|state\.activeClass\?\.school_id!==schoolId/);
  assert.match(opener,/current\?\.storage_path!==r\.storage_path/);
  assert.match(code,/\[data-open-resource\]/);
  assert.match(code,/openResourceFile\(open\.dataset\.openResource\)/);
});


test('student portal boot ignores stale account hydration after sign-out or account switch',()=>{
  const code=source('school-student.js');
  assert.match(code,/studentBootRequest=0/);
  const start=code.indexOf('async function boot(user){');
  const end=code.indexOf('async function loadClass(){',start);
  assert.ok(start>=0&&end>start,'student boot handler exists');
  const boot=code.slice(start,end);
  assert.match(boot,/const bootRequest=\+\+studentBootRequest/);
  assert.match(boot,/isCurrentBoot=\(\)=>studentBootRequest===bootRequest&&state\.user\?\.id===user\.id/);
  assert.equal((boot.match(/if\(!isCurrentBoot\(\)\)return/g)||[]).length,4,
    'boot verifies the account after each awaited membership, roster and profile stage and suppresses stale errors');
  assert.match(boot,/catch\(error\)\{\s*if\(!isCurrentBoot\(\)\)return/);
  assert.match(code,/studentBootRequest\+\+;classLoadRequest\+\+;resourceLoadRequest\+\+;resetAdditionalLearning\(\);state\.user=null/);
  assert.match(code,/event==='SIGNED_OUT'\|\|\(state\.user\?\.id&&nextId&&nextId!==state\.user\.id\)/);
});


test('initial class load ignores a superseded resource query error without aborting class data',()=>{
  const code=source('school-student.js');
  const start=code.indexOf('async function loadClass(){');
  const end=code.indexOf('async function loadLiveSessions(){',start);
  assert.ok(start>=0&&end>start,'class loader exists');
  const loader=code.slice(start,end);
  assert.match(loader,/resourceRequestId=\+\+resourceLoadRequest/);
  assert.match(loader,/if\(resourceRequestId===resourceLoadRequest&&resourceError\)throw resourceError/);
  assert.ok(loader.indexOf('resourceRequestId===resourceLoadRequest&&resourceError')<
    loader.indexOf('if(resourceRequestId===resourceLoadRequest)state.resources=resources||[]'),
    'only the current resource request may fail the class load');
  assert.match(loader,/if\(resourceRequestId===resourceLoadRequest\)state\.resources=resources\|\|\[\]/);
});
