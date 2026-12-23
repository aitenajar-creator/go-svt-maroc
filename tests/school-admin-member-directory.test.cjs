const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');

test('school member directory is backed by a restricted read-only RPC',()=>{
  const sql=read('supabase/migrations/20261223000900_school_admin_member_directory.sql');
  assert.match(sql,/security definer/i);
  assert.match(sql,/set search_path = ''/i);
  assert.match(sql,/school_owner','school_admin','academic_director','coordinator/);
  assert.match(sql,/v_role = 'coordinator'/);
  assert.match(sql,/school_teacher_assignments/);
  assert.match(sql,/school_class_members/);
  assert.match(sql,/vs\.status = 'active'/);
  assert.match(sql,/finance managers are denied/i);
  assert.match(sql,/revoke all on function public\.gosvt_school_admin_list_members[\s\S]*from public, anon/i);
  assert.match(sql,/grant execute on function public\.gosvt_school_admin_list_members[\s\S]*to authenticated/i);
  assert.doesNotMatch(sql,/\b(insert into|update public\.|delete from)\b/i);
});

test('school admin directory uses the server-side scoped RPC and never reads profile tables directly',()=>{
  const js=read('school-admin.js');
  assert.match(js,/gosvt_school_admin_list_members/);
  assert.match(js,/DIRECTORY_ROLES/);
  assert.match(js,/school_owner','school_admin/);
  assert.match(js,/p_school_id:selectedSchool/);
  assert.match(js,/p_limit:100/);
  assert.doesNotMatch(js,/from\(['"]school_memberships['"]\).*select\(['"]\*['"]\)/s);
});

test('directory UI is searchable, role-filtered, and translated in all three languages',()=>{
  const html=read('school-admin.html');
  for(const id of ['member-directory','directory-role','directory-search','directory-refresh','directory-list','directory-status'])assert(html.includes('id="'+id+'"'));
  for(const lang of ['data-lang-ar','data-lang-fr','data-lang-en'])assert(html.includes(lang));
  const css=read('school-admin.css');
  assert.match(css,/\.directory-list/);
  assert.match(css,/@media\(max-width:700px\)/);
});

test('school member directory migration is registered in the main project manifest',()=>{
  const manifest=JSON.parse(read('supabase/project-manifest.json'));
  assert(manifest.projects.main.migrations.includes('20261223000900_school_admin_member_directory.sql'));
});
