const test=require('node:test');
const assert=require('node:assert/strict');
const {PGlite}=require('@electric-sql/pglite');
const {source}=require('./helpers.cjs');

const ids={
 owner:'00000000-0000-0000-0000-000000000001',
 admin:'00000000-0000-0000-0000-000000000002',
 teacher:'00000000-0000-0000-0000-000000000003',
 student:'00000000-0000-0000-0000-000000000004',
 finance:'00000000-0000-0000-0000-000000000005',
 school:'10000000-0000-0000-0000-000000000001'
};

test('school membership lifecycle migration executes and audits authorized status changes',async()=>{
 const db=new PGlite();
 const as=async id=>{
  await db.exec('reset role;');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
  await db.exec('set role authenticated;');
 };
 try{
  await db.exec(`
   create role authenticated;
   create role anon;
   create role service_role;
   create schema auth;
   create schema private;
   create or replace function auth.uid() returns uuid language sql stable as
   $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
   create table public.profiles(id uuid primary key,display_name text);
   create table public.virtual_schools(id uuid primary key,status text not null);
   create table public.school_memberships(
    id uuid primary key default gen_random_uuid(),
    school_id uuid not null references public.virtual_schools(id),
    user_id uuid not null references public.profiles(id),
    role text not null,
    status text not null,
    joined_at timestamptz not null default now(),
    invited_by uuid references public.profiles(id),
    updated_at timestamptz not null default now(),
    unique(school_id,user_id)
   );
   insert into public.profiles(id,display_name) values
    ('${ids.owner}','Owner'),('${ids.admin}','Admin'),('${ids.teacher}','Teacher'),
    ('${ids.student}','Student'),('${ids.finance}','Finance');
   insert into public.virtual_schools values('${ids.school}','active');
   insert into public.school_memberships(school_id,user_id,role,status) values
    ('${ids.school}','${ids.owner}','school_owner','active'),
    ('${ids.school}','${ids.admin}','school_admin','active'),
    ('${ids.school}','${ids.teacher}','teacher','active'),
    ('${ids.school}','${ids.student}','student','active'),
    ('${ids.school}','${ids.finance}','finance_manager','active');
   grant usage on schema public,auth to authenticated;
   grant select,insert,update,delete on public.school_memberships to authenticated;
  `);
  await db.exec(source('supabase/migrations/20261223214427_school_admin_membership_lifecycle.sql'));
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[ids.owner]);
  assert.equal((await db.query("select has_table_privilege('authenticated','public.school_memberships','INSERT') as allowed")).rows[0].allowed,true);
  assert.equal((await db.query("select has_table_privilege('authenticated','public.school_memberships','UPDATE') as allowed")).rows[0].allowed,true);

  await as(ids.admin);
  const changed=await db.query(
   "select public.gosvt_school_admin_set_member_status($1,$2,'suspended',$3) as result",
   [ids.school,ids.teacher,'Documented administrative decision']
  );
  assert.equal(changed.rows[0].result.success,true);
  assert.equal(changed.rows[0].result.membership_status,'suspended');
  await db.exec('reset role;');
  const event=(await db.query('select actor_user_id,target_user_id,previous_status,new_status,reason from public.school_membership_audit_events')).rows[0];
  assert.deepEqual(event,{
   actor_user_id:ids.admin,target_user_id:ids.teacher,previous_status:'active',
   new_status:'suspended',reason:'Documented administrative decision'
  });

  await as(ids.admin);
  await assert.rejects(
   db.query("select public.gosvt_school_admin_set_member_status($1,$2,'active',$3)",[ids.school,ids.owner,'Attempt owner change']),
   /school_owner_membership_is_protected/
  );
  await assert.rejects(
   db.query("select public.gosvt_school_admin_set_member_status($1,$2,'suspended',$3)",[ids.school,ids.finance,'Attempt finance change']),
   /school_admin_cannot_manage_this_role/
  );
  await assert.rejects(
   db.query("select public.gosvt_school_admin_set_member_status($1,$2,'suspended',$3)",[ids.school,ids.admin,'Self change']),
   /cannot_change_own_school_membership/
  );
  await as(ids.finance);
  await assert.rejects(
   db.query("select public.gosvt_school_admin_set_member_status($1,$2,'active',$3)",[ids.school,ids.teacher,'Unauthorized actor']),
   /school_membership_action_not_authorized/
  );
  await as(ids.owner);
  const reactivated=await db.query(
   "select public.gosvt_school_admin_set_member_status($1,$2,'active',$3) as result",
   [ids.school,ids.teacher,'Approved return to active status']
  );
  assert.equal(reactivated.rows[0].result.membership_status,'active');
  await db.exec('reset role;');
  assert.equal((await db.query('select count(*)::int as n from public.school_membership_audit_events')).rows[0].n,2);
  await assert.rejects(db.query("update public.school_membership_audit_events set reason='tampered'"),/school_membership_audit_is_append_only/);
  await assert.rejects(db.query('delete from public.school_membership_audit_events'),/school_membership_audit_is_append_only/);
 }finally{await db.close();}
});

test('membership lifecycle UI and migration preserve the existing school registry contract',()=>{
 const sql=source('supabase/migrations/20261223214427_school_admin_membership_lifecycle.sql');
 const foundation=source('supabase/migrations/20261208000200_virtual_school_foundation.sql');
 const registry=source('admin-virtual-school.js');
 const ui=source('school-admin.js');
 assert.match(foundation,/create policy school_memberships_admin_write[\s\S]*for all to authenticated/i);
 assert.match(registry,/from\('school_memberships'\)\.insert\(row\)/);
 assert.match(registry,/from\('school_memberships'\)\.update\(/);
 assert.doesNotMatch(sql,/revoke insert,update,delete on public\.school_memberships/i);
 assert.match(sql,/as \$audit_guard\$/);
 assert.match(sql,/before update or delete on public\.school_membership_audit_events/i);
 assert.match(ui,/gosvt_school_admin_set_member_status/);
 assert.match(ui,/window\.GOSVTAuditDialog\.open/);
 assert.doesNotMatch(ui,/window\.prompt/);
});
