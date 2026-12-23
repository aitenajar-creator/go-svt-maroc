const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const js=fs.readFileSync(path.join(root,'admin-virtual-school.js'),'utf8');

test('school manager script parses after per-institution authorization changes',()=>{
  assert.doesNotThrow(()=>new Function(js));
});

test('non-platform managers are verified against the selected school membership',()=>{
  assert.match(js,/async function verify\(userId,schoolId=state\.school\)/);
  assert.match(js,/query=query\.eq\('school_id',schoolId\)/);
  assert.match(js,/state\.schoolRoles=\[\.\.\.new Set\(\(members\|\|\[\]\)\.map\(x=>x\.role\)\)\]/);
});

test('school selector only lists institutions where the user has an active management role',()=>{
  assert.match(js,/from\('school_memberships'\)\.select\('school_id'\)/);
  assert.match(js,/\.eq\('user_id',state\.userId\)\.eq\('status','active'\)\.in\('role',allowed\)/);
  assert.match(js,/schoolQuery=schoolQuery\.in\('id',schoolIds\)/);
  assert.match(js,/if\(!await verify\(state\.userId,state\.school\)\)/);
});

test('switching institutions rechecks the selected institution before loading its data',()=>{
  assert.match(js,/vs-school-select'\)\.addEventListener\('change'/);
  assert.match(js,/لا تملك صلاحية إدارية في المؤسسة المختارة/);
  assert.match(js,/async function loadAll\(\)\{if\(!state\.school\)return;if\(!state\.userId\|\|!await verify\(state\.userId,state\.school\)\)/);
});

test('school management controls follow the selected institution role instead of a cross-school role union',()=>{
  assert.match(js,/function applyRoleVisibility\(\)/);
  assert.match(js,/roles\.some\(r=>\['school_owner','school_admin'\]\.includes\(r\)\)/);
  assert.match(js,/roles\.some\(r=>\['school_owner','school_admin','academic_director'\]\.includes\(r\)\)/);
  assert.match(js,/show\(\$\('vs-guardian-form'\)\?\.closest\('\.vs-guardian-card'\),academic\)/);
  assert.doesNotMatch(js,/state\.schoolRoles\.includes\('coordinator'\)\)\{/);
});

test('platform administrators retain their global school management access',()=>{
  assert.match(js,/state\.platformAdmin=data\?\.role==='admin'/);
  assert.match(js,/if\(state\.platformAdmin\)\{state\.schoolRoles=\[\];return true;\}/);
  assert.match(js,/if\(state\.platformAdmin\)await Promise\.all\(\[loadStudentRegistry\(\),loadTeacherRegistry\(\)\]\)/);
});
