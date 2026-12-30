const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');

test('membership lifecycle RPC enforces school and role boundaries',()=>{
  const sql=read('supabase/migrations/20261223214427_school_admin_membership_lifecycle.sql');
  assert.match(sql,/security definer/i);
  assert.match(sql,/set search_path = ''/i);
  assert.match(sql,/vs\.status='active'/);
  assert.match(sql,/v_actor_role not in \('school_owner','school_admin'\)/);
  assert.match(sql,/v_target_role='school_owner'/);
  assert.match(sql,/school_admin_cannot_manage_this_role/);
  assert.match(sql,/cannot_change_own_school_membership/);
  assert.match(sql,/p_new_status not in \('active','suspended'\)/);
  assert.match(sql,/insert into public\.school_membership_audit_events/);
  assert.match(sql,/revoke all on function public\.gosvt_school_admin_set_member_status[\s\S]*from public,anon/);
  assert.match(sql,/grant execute on function public\.gosvt_school_admin_set_member_status[\s\S]*to authenticated/);
  assert.doesNotMatch(sql,/\b(delete from public\.school_memberships|drop table public\.school_memberships)\b/i);
});

  // Direct table writes must be revoked; reads remain available to authenticated school members.
test('membership audit log is inaccessible to authenticated clients directly',()=>{
  const sql=read('supabase/migrations/20261223214427_school_admin_membership_lifecycle.sql');
  assert.match(sql,/alter table public\.school_membership_audit_events enable row level security/i);
  assert.match(sql,/revoke all on public\.school_membership_audit_events from public,anon,authenticated/i);
  assert.match(sql,/before update or delete on public.*school_membership_audit_events/i);
  assert.match(sql,/as \$audit_guard\$/);
  assert.match(sql,/\$audit_guard\$;/);
  assert.doesNotMatch(sql,/revoke insert,update,delete on public\.school_memberships/i);
  assert.match(sql,/school_membership_audit_is_append_only/);
  assert.match(sql,/actor_user_id uuid not null/);
  assert.match(sql,/target_user_id uuid not null/);
  assert.match(sql,/reason text not null/);
});

test('school admin UI calls the audited RPC only after confirmation',()=>{
  const js=read('school-admin.js');
  assert.match(js,/gosvt_school_admin_set_member_status/);
  assert.match(js,/window\.GOSVTAuditDialog\.open/);
  assert.match(js,/window\.GOSVTAuditDialog\.confirm/);
  assert.doesNotMatch(js,/window\.(confirm|prompt)\(/);
  assert.match(js,/minLength:5/);
  assert.match(js,/maxLength:500/);
  assert.doesNotMatch(js,/window\.prompt/);
  assert.match(js,/cleanReason.length<5\|\|cleanReason.length>500/);
  assert.match(js,/p_reason:/);
  assert.match(js,/data-member-action/);
  assert.match(js,/directoryOffset/);
  assert.match(js,/p_offset:directoryOffset/);
  assert.match(js,/directory-prev/);
  assert.match(js,/directory-next/);
  assert.match(js,/\['active','suspended'\]\.includes\(row\.membership_status\)/);
  assert.doesNotMatch(js,/from\(['"]school_memberships['"]\)\.update/);
});

test('membership lifecycle migration is registered in the main manifest',()=>{
  const manifest=JSON.parse(read('supabase/project-manifest.json'));
  assert(manifest.projects.main.migrations.includes('20261223214427_school_admin_membership_lifecycle.sql'));
});
