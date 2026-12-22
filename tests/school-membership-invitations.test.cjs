const test=require('node:test');
const assert=require('node:assert/strict');
const {PGlite}=require('@electric-sql/pglite');
const {source}=require('./helpers.cjs');

const ids={
 owner:'00000000-0000-0000-0000-000000000001',
 admin:'00000000-0000-0000-0000-000000000002',
 teacher:'00000000-0000-0000-0000-000000000003',
 other:'00000000-0000-0000-0000-000000000004',
 school:'10000000-0000-0000-0000-000000000001'
};

test('school invitations are role-scoped, single-use, email-bound and audited',async()=>{
 const db=new PGlite();
 const as=async(id,email,verified=true)=>{
  await db.exec('reset role;');
  const claims=JSON.stringify({sub:id,email,email_verified:verified});
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
  await db.query("select set_config('request.jwt.claims',$1,false)",[claims]);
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
   create or replace function auth.jwt() returns jsonb language sql stable as
    $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
   create table public.profiles(id uuid primary key,display_name text);
   create table public.virtual_schools(id uuid primary key,name text,status text);
   create table public.school_memberships(
    id uuid primary key default gen_random_uuid(),
    school_id uuid not null references public.virtual_schools(id),
    user_id uuid not null references public.profiles(id),
    role text not null,
    status text not null,
    invited_by uuid references public.profiles(id),
    updated_at timestamptz not null default now(),
    unique(school_id,user_id)
   );
   insert into public.profiles values
    ('${ids.owner}','Owner'),('${ids.admin}','Admin'),('${ids.teacher}','Teacher'),('${ids.other}','Other');
   insert into public.virtual_schools values('${ids.school}','Test School','active');
   insert into public.school_memberships(school_id,user_id,role,status) values
    ('${ids.school}','${ids.owner}','school_owner','active'),
    ('${ids.school}','${ids.admin}','school_admin','active');
   grant usage on schema public,auth,private to authenticated;
   grant select,insert,update,delete on all tables in schema public to authenticated;
   grant execute on all functions in schema auth to authenticated;
  `);
  // PGlite does not bundle pgcrypto. Supply deterministic test-only shims;
  // production migration continues to use Supabase's real pgcrypto extension.
  await db.exec(`
   create schema extensions;
   create or replace function extensions.gen_random_bytes(p_size integer)
   returns bytea language sql volatile as $
    select decode(substr(replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-',''),1,p_size*2),'hex')
   $;
   create or replace function extensions.digest(p_value text,p_algorithm text)
   returns bytea language sql immutable as $
    select decode(md5(p_value)||md5(p_algorithm||':'||p_value),'hex')
   $;
  `);
  const migration=source('supabase/migrations/20261222001300_school_membership_invitations.sql')
   .replace(/create schema if not exists extensions;\\s*create extension if not exists pgcrypto with schema extensions;/i,'');
  await db.exec(migration);
  await as(ids.admin,'admin@example.org');
  const created=await db.query(
   "select public.gosvt_school_admin_create_invitation($1,$2,$3) as invitation",
   [ids.school,'teacher@example.org','teacher']
  );
  const invite=created.rows[0].invitation;
  assert.match(invite.token,/^[0-9a-f]{64}$/);
  assert.equal(invite.email,'teacher@example.org');
  await assert.rejects(
   db.query("select public.gosvt_school_admin_create_invitation($1,$2,$3)",[ids.school,'boss@example.org','school_admin']),
   /school_admin_cannot_invite_this_role/
  );
  await assert.rejects(
   db.query("select public.gosvt_school_admin_create_invitation($1,$2,$3)",[ids.school,'teacher@example.org','teacher']),
   /school_invitation_already_pending/
  );
  await as(ids.other,'wrong@example.org');
  await assert.rejects(
   db.query('select public.gosvt_school_accept_invitation($1)',[invite.token]),
   /invitation_email_mismatch/
  );
  await as(ids.teacher,'teacher@example.org',false);
  await assert.rejects(
   db.query('select public.gosvt_school_accept_invitation($1)',[invite.token]),
   /verified_email_required/
  );
  await as(ids.teacher,'teacher@example.org',true);
  const accepted=await db.query('select public.gosvt_school_accept_invitation($1) as result',[invite.token]);
  assert.equal(accepted.rows[0].result.accepted,true);
  assert.equal(accepted.rows[0].result.role,'teacher');
  await db.exec('reset role;');
  assert.equal((await db.query("select status from public.school_memberships where school_id=$1 and user_id=$2",[ids.school,ids.teacher])).rows[0].status,'active');
  await as(ids.teacher,'teacher@example.org',true);
  await assert.rejects(db.query('select public.gosvt_school_accept_invitation($1)',[invite.token]),/invitation_not_pending/);
  await as(ids.owner,'owner@example.org');
  const revoke=await db.query(
   "select public.gosvt_school_admin_create_invitation($1,$2,$3) as invitation",
   [ids.school,'other@example.org','school_admin']
  );
  await db.query('select public.gosvt_school_admin_revoke_invitation($1)',[revoke.rows[0].invitation.id]);
  await assert.rejects(
   db.query('select public.gosvt_school_accept_invitation($1)',[revoke.rows[0].invitation.token]),
   /invitation_not_pending/
  );
  await db.exec('reset role;');
  const events=(await db.query('select event_type from public.school_membership_invitation_events order by created_at,id')).rows.map(x=>x.event_type);
  assert.deepEqual(events,['created','accepted','created','revoked']);
  await assert.rejects(db.query("update public.school_membership_invitation_events set email='changed@example.org'"),/school_membership_invitation_events_are_append_only/);
  await assert.rejects(db.query('delete from public.school_membership_invitation_events'),/school_membership_invitation_events_are_append_only/);
 }finally{await db.close();}
});

test('invitation migration exposes only bounded RPC operations and requires verified matching email',()=>{
 const sql=source('supabase/migrations/20261222001300_school_membership_invitations.sql');
 assert.match(sql,/token_hash text not null unique/i);
 assert.match(sql,/v_inv\.email<>v_email/i);
 assert.match(sql,/email_verified/i);
 assert.match(sql,/expires_at<=now\(\)/i);
 assert.match(sql,/school_admin_cannot_invite_this_role/i);
 assert.match(sql,/school_membership_invitation_events_are_append_only/i);
 assert.match(sql,/revoke all on public\.school_membership_invitations from public,anon,authenticated/i);
 const page=source('school-invite.html');
 assert.match(page,/gosvt_school_accept_invitation/);
 assert.match(page,/verified|الحساب/i);
 const ui=source('school-admin.js');
 assert.match(ui,/gosvt_school_admin_create_invitation/);
 assert.match(ui,/gosvt_school_admin_revoke_invitation/);
});
