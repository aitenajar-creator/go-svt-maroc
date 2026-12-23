const test=require('node:test');
const assert=require('node:assert/strict');
const {PGlite}=require('@electric-sql/pglite');
const {source}=require('./helpers.cjs');

const ids={
 owner:'00000000-0000-0000-0000-000000000001',
 manager:'00000000-0000-0000-0000-000000000002',
 reader:'00000000-0000-0000-0000-000000000003',
 target:'00000000-0000-0000-0000-000000000004',
 mainSchool:'10000000-0000-0000-0000-000000000001',
 otherSchool:'10000000-0000-0000-0000-000000000002',
 draftSchool:'10000000-0000-0000-0000-000000000003',
 archivedSchool:'10000000-0000-0000-0000-000000000004'
};

const fixture=[
 'create schema auth;',
 'create schema gosvt_governance_private;',
 'create role anon;',
 'create role authenticated;',
 'grant usage on schema auth, public, gosvt_governance_private to authenticated;',
 "create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;",
 'grant execute on function auth.uid() to authenticated;',
 'create table public.profiles(id uuid primary key, role text not null);',
 "create table public.virtual_schools(id uuid primary key,slug text not null unique,status text not null check(status in ('draft','active','suspended','archived')),updated_at timestamptz not null default now());",
 "create table public.platform_staff_roles(user_id uuid primary key references public.profiles(id),permissions text[] not null default '{}',is_active boolean not null default true,granted_by uuid not null references public.profiles(id),granted_at timestamptz not null default now(),revoked_at timestamptz,constraint platform_staff_roles_permissions_valid check(permissions <@ array['chat.review','audit.read','platform.overview','schools.read','schools.manage','communications.send']::text[] and array_position(permissions,null) is null),constraint platform_staff_roles_revocation_consistent check((is_active and revoked_at is null) or (not is_active and revoked_at is not null)));",
 'create table public.platform_governance_audit(id bigint generated always as identity primary key,actor_id uuid,action text not null,target_type text not null,target_id text,reason text,metadata jsonb not null default \'{}\'::jsonb,created_at timestamptz not null default now());',
 "create function gosvt_governance_private.platform_owner() returns boolean language sql stable security definer set search_path=pg_catalog,public as $$ select exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='admin') $$;",
 "create function gosvt_governance_private.platform_has_permission(p_permission text) returns boolean language sql stable security definer set search_path=pg_catalog,public,gosvt_governance_private as $$ select gosvt_governance_private.platform_owner() or exists(select 1 from public.platform_staff_roles r where r.user_id=auth.uid() and r.is_active and p_permission=any(r.permissions)) $$;",
 "create function gosvt_governance_private.platform_audit_append(p_action text,p_target_type text,p_target_id text,p_reason text,p_metadata jsonb default '{}'::jsonb) returns bigint language plpgsql security definer set search_path=pg_catalog,public as $$ declare v_id bigint; begin insert into public.platform_governance_audit(actor_id,action,target_type,target_id,reason,metadata) values(auth.uid(),p_action,p_target_type,p_target_id,p_reason,coalesce(p_metadata,'{}'::jsonb)) returning id into v_id; return v_id; end $$;",
 "insert into public.profiles(id,role) values ('"+ids.owner+"','admin'),('"+ids.manager+"','teacher'),('"+ids.reader+"','teacher'),('"+ids.target+"','teacher');",
 "insert into public.virtual_schools(id,slug,status) values ('"+ids.mainSchool+"','go-svt-maroc','active'),('"+ids.otherSchool+"','partner-school','active'),('"+ids.draftSchool+"','draft-school','draft'),('"+ids.archivedSchool+"','old-school','archived');",
 "insert into public.platform_staff_roles(user_id,permissions,granted_by) values ('"+ids.manager+"',array['schools.read']::text[],'"+ids.owner+"'),('"+ids.reader+"',array['schools.read']::text[],'"+ids.owner+"');"
].join('\n');

test('platform school lifecycle RPC enforces permissions, safe transitions, primary-school protection and audit trail',async()=>{
 const db=new PGlite();
 const as=async id=>{await db.exec('reset role;');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec('set role authenticated;');};
 const admin=async()=>db.exec('reset role;');
 try{
  await db.exec(fixture);
  await db.exec(source('supabase/migrations/20261223200200_platform_school_lifecycle_management.sql'));
  await as(ids.manager);
  assert.equal((await db.query("select public.gosvt_platform_has_permission('schools.manage') as ok")).rows[0].ok,false);
  await assert.rejects(db.query('select * from public.gosvt_platform_set_school_status($1,$2,$3)',[ids.otherSchool,'suspended','A documented reason to suspend this institution']),/platform_school_manage_not_authorized/);
  await as(ids.owner);
  assert.deepEqual((await db.query('select public.gosvt_platform_my_permissions() as permissions')).rows[0].permissions,['chat.review','audit.read','platform.overview','schools.read','schools.manage','communications.send']);
  await assert.rejects(db.query('select public.gosvt_platform_set_manager($1,$2,true,$3)',[ids.target,['schools.manage'],'Delegation reason']),/invalid_manager_permissions/);
  await db.query('select public.gosvt_platform_set_manager($1,$2,true,$3)',[ids.manager,['schools.read','schools.manage'],'Authorized school lifecycle management']);
  await as(ids.manager);
  assert.equal((await db.query("select public.gosvt_platform_has_permission('schools.manage') as ok")).rows[0].ok,true);
  const suspended=(await db.query('select * from public.gosvt_platform_set_school_status($1,$2,$3)',[ids.otherSchool,'suspended','Documented suspension after institutional compliance review'])).rows[0];
  assert.equal(suspended.previous_status,'active');
  assert.equal(suspended.school_status,'suspended');
  await admin();
  assert.equal((await db.query('select status from public.virtual_schools where id=$1',[ids.otherSchool])).rows[0].status,'suspended');
  const audit=(await db.query("select actor_id,action,target_type,target_id,reason,metadata from public.platform_governance_audit where action='platform.school_suspended'")).rows[0];
  assert.equal(audit.actor_id,ids.manager);
  assert.equal(audit.target_type,'virtual_school');
  assert.equal(audit.target_id,ids.otherSchool);
  assert.match(audit.reason,/Documented suspension/);
  assert.equal(audit.metadata.previous_status,'active');
  assert.equal(audit.metadata.new_status,'suspended');
  await as(ids.manager);
  await db.query('select * from public.gosvt_platform_set_school_status($1,$2,$3)',[ids.otherSchool,'active','Institution review completed and access is approved']);
  await admin();
  assert.equal((await db.query('select status from public.virtual_schools where id=$1',[ids.otherSchool])).rows[0].status,'active');
  await as(ids.manager);
  await db.query('select * from public.gosvt_platform_set_school_status($1,$2,$3)',[ids.draftSchool,'active','Initial school verification is complete']);
  await admin();
  assert.equal((await db.query('select status from public.virtual_schools where id=$1',[ids.draftSchool])).rows[0].status,'active');
  await as(ids.manager);
  await assert.rejects(db.query('select * from public.gosvt_platform_set_school_status($1,$2,$3)',[ids.archivedSchool,'active','Restore this archived institution']),/platform_school_status_transition_invalid/);
  await assert.rejects(db.query('select * from public.gosvt_platform_set_school_status($1,$2,$3)',[ids.otherSchool,'active','Repeat an unchanged status transition']),/platform_school_status_unchanged/);
  await assert.rejects(db.query('select * from public.gosvt_platform_set_school_status($1,$2,$3)',[ids.otherSchool,'suspended','too short']),/administrative_reason_required/);
  await assert.rejects(db.query('select * from public.gosvt_platform_set_school_status($1,$2,$3)',[ids.mainSchool,'suspended','Attempt to suspend the primary GO SVT institution']),/platform_primary_school_protected/);
  await admin();
  assert.equal((await db.query('select status from public.virtual_schools where id=$1',[ids.mainSchool])).rows[0].status,'active');
  await as(ids.reader);
  await assert.rejects(db.query('select * from public.gosvt_platform_set_school_status($1,$2,$3)',[ids.otherSchool,'suspended','Reader has no lifecycle permission']),/platform_school_manage_not_authorized/);
  await as(ids.owner);
  await db.query('select * from public.gosvt_platform_set_school_status($1,$2,$3)',[ids.mainSchool,'suspended','Platform owner authorized primary institution suspension']);
  await admin();
  assert.equal((await db.query('select status from public.virtual_schools where id=$1',[ids.mainSchool])).rows[0].status,'suspended');
 }finally{await db.close();}
});

test('school lifecycle controls are capability-gated and expose only reversible operational transitions',()=>{
 const sql=source('supabase/migrations/20261223200200_platform_school_lifecycle_management.sql');
 assert.match(sql,/schools\.manage/);
 assert.match(sql,/not \(v_permissions <@ v_allowed\)/);
 assert.match(sql,/schools\.manage' = any\(permissions\)[\s\S]*schools\.read' = any\(permissions\)/);
 assert.match(sql,/platform_has_permission\('schools\.manage'\)/);
 assert.match(sql,/for update/i);
 assert.match(sql,/v_previous_status = 'archived'/);
 assert.match(sql,/platform_primary_school_protected/);
 assert.match(sql,/platform_audit_append[\s\S]*platform\.school_suspended/);
 assert.match(sql,/char_length\(btrim\(p_reason\)\) not between 20 and 1000/);
 assert.match(sql,/revoke all on function public\.gosvt_platform_set_school_status\(uuid,text,text\) from public, anon/i);
 assert.match(sql,/grant execute on function public\.gosvt_platform_set_school_status\(uuid,text,text\) to authenticated/i);
});
