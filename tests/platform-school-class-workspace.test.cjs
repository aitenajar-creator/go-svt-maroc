'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {PGlite}=require('@electric-sql/pglite');
const {source}=require('./helpers.cjs');

test('delegated class workspace is audited, tenant-scoped and restricted to schools.manage',()=>{
 const sql=source('supabase/migrations/20261223214441_platform_school_class_management_workspace.sql');
 const start=sql.indexOf('create or replace function public.gosvt_platform_school_class_workspace(');
 const end=sql.indexOf('revoke all on function public.gosvt_platform_school_class_workspace',start);
 const body=sql.slice(start,end);
 assert.ok(start>=0&&end>start);
 assert.match(body,/security definer/i);
 assert.match(body,/platform_has_permission\('schools\.manage'\)/i);
 assert.match(body,/platform\.school_class_workspace_viewed/);
 for(const table of ['virtual_schools','school_academic_years','school_departments','school_classes','school_memberships','school_class_members','school_teacher_assignments','tutoring_subjects']) {
  assert.match(body,new RegExp('from public\\.'+table+'\\b','i'),table+' must be part of the scoped read model');
 }
 assert.match(body,/where sm\.school_id=p_school_id and sm\.role='student' and sm\.status='active'/i);
 assert.match(body,/where sm\.school_id=p_school_id and sm\.role='teacher' and sm\.status='active'/i);
 assert.match(body,/where scm\.school_id=p_school_id and scm\.status='active'/i);
 assert.doesNotMatch(body,/email|phone|contact_email/i);
 assert.match(sql,/revoke all on function public\.gosvt_platform_school_class_workspace\(uuid\) from public, anon/i);
 assert.match(sql,/grant execute on function public\.gosvt_platform_school_class_workspace\(uuid\) to authenticated/i);
});

test('unified app and school admin use the audited workspace for delegated managers',()=>{
 const app=source('mobile-app.html');
 const admin=source('school-admin.js');
 const manifest=JSON.parse(source('supabase/project-manifest.json'));
 const migrations=manifest.projects.main.migrations;
 const classes=migrations.indexOf('20261223214439_school_class_management_batch_archive.sql');
 const workspace=migrations.indexOf('20261223214441_platform_school_class_management_workspace.sql');
 assert.match(app,/permissions\.includes\('schools\.manage'\)/);
 assert.match(app,/platform-school-classes-entry/);
 assert.match(app,/link\.href='\/school-admin\.html'/);
 assert.match(admin,/platformManagerMode/);
 assert.match(admin,/gosvt_platform_school_class_workspace/);
 assert.match(admin,/if\(platformManagerMode\)/);
 assert.ok(classes>=0&&workspace>classes,'workspace read model must follow class operation RPCs');
});

test('workspace read RPC returns only the selected institution and writes an audit event',async()=>{
 const db=new PGlite();
 const ids={
  owner:'00000000-0000-0000-0000-000000000001',
  manager:'00000000-0000-0000-0000-000000000002',
  reader:'00000000-0000-0000-0000-000000000003',
  studentA:'00000000-0000-0000-0000-000000000004',
  studentB:'00000000-0000-0000-0000-000000000005',
  schoolA:'10000000-0000-0000-0000-000000000001',
  schoolB:'10000000-0000-0000-0000-000000000002',
  yearA:'20000000-0000-0000-0000-000000000001',
  classA:'30000000-0000-0000-0000-000000000001',
  subject:'40000000-0000-0000-0000-000000000001'
 };
 const as=async id=>{
  await db.exec('reset role;');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
  await db.exec('set role authenticated;');
 };
 try{
  await db.exec(`
   create role anon;
   create role authenticated;
   create schema auth;
   create schema gosvt_governance_private;
   create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
   create table public.profiles(id uuid primary key,display_name text);
   create table public.virtual_schools(id uuid primary key,name text,slug text,status text,timezone text);
   create table public.school_academic_years(id uuid primary key,school_id uuid,name text,starts_on date,ends_on date,status text);
   create table public.school_departments(id uuid primary key,school_id uuid,name text,slug text);
   create table public.school_classes(id uuid primary key,school_id uuid,academic_year_id uuid,department_id uuid,name text,code text,study_level text,study_track text,status text,capacity integer);
   create table public.school_memberships(id uuid primary key,school_id uuid,user_id uuid,role text,status text);
   create table public.school_class_members(id uuid primary key,school_id uuid,class_id uuid,student_id uuid,status text);
   create table public.tutoring_subjects(id uuid primary key,name text,is_active boolean);
   create table public.school_teacher_assignments(id uuid primary key,school_id uuid,class_id uuid,teacher_id uuid,subject_id uuid,weekly_hours numeric,status text,created_at timestamptz);
   create table public.platform_staff_roles(user_id uuid primary key,permissions text[] not null);
   create table public.platform_governance_audit(id bigint generated always as identity primary key,actor_id uuid,action text,target_type text,target_id text,reason text,metadata jsonb,created_at timestamptz default now());
   create function gosvt_governance_private.platform_has_permission(p_permission text) returns boolean
    language sql stable security definer set search_path=pg_catalog,public
    as $$ select exists(select 1 from public.platform_staff_roles r where r.user_id=auth.uid() and p_permission=any(r.permissions)) $$;
   create function gosvt_governance_private.platform_audit_append(p_action text,p_target_type text,p_target_id text,p_reason text,p_metadata jsonb default '{}'::jsonb)
    returns bigint language plpgsql security definer set search_path=pg_catalog,public
    as $$ declare v_id bigint; begin insert into public.platform_governance_audit(actor_id,action,target_type,target_id,reason,metadata) values(auth.uid(),p_action,p_target_type,p_target_id,p_reason,coalesce(p_metadata,'{}'::jsonb)) returning id into v_id; return v_id; end $$;
   insert into public.profiles(id,display_name) values
    ('${ids.manager}','Delegated Manager'),('${ids.reader}','Read Only'),('${ids.studentA}','Student A'),('${ids.studentB}','Student B');
   insert into public.virtual_schools values
    ('${ids.schoolA}','School A','school-a','active','Africa/Casablanca'),
    ('${ids.schoolB}','School B','school-b','active','Africa/Casablanca');
   insert into public.platform_staff_roles values
    ('${ids.manager}',array['schools.read','schools.manage']::text[]),
    ('${ids.reader}',array['schools.read']::text[]);
   insert into public.school_academic_years values
    ('${ids.yearA}','${ids.schoolA}','2026/2027','2026-09-01','2027-06-30','current');
   insert into public.school_classes values
    ('${ids.classA}','${ids.schoolA}','${ids.yearA}',null,'2BAC SVT','2SVT','2BAC','2BACSVT','active',30);
   insert into public.school_memberships values
    ('50000000-0000-0000-0000-000000000001','${ids.schoolA}','${ids.studentA}','student','active'),
    ('50000000-0000-0000-0000-000000000002','${ids.schoolB}','${ids.studentB}','student','active');
   insert into public.school_class_members values
    ('60000000-0000-0000-0000-000000000001','${ids.schoolA}','${ids.classA}','${ids.studentA}','active');
   insert into public.tutoring_subjects values ('${ids.subject}','SVT',true);
   grant usage on schema public,auth,gosvt_governance_private to authenticated;
   grant execute on function auth.uid() to authenticated;
  `);
  await db.exec(source('supabase/migrations/20261223214441_platform_school_class_management_workspace.sql'));
  await as(ids.reader);
  await assert.rejects(db.query('select public.gosvt_platform_school_class_workspace($1)',[ids.schoolA]),/platform_school_manage_not_authorized/);
  await as(ids.manager);
  const workspace=(await db.query('select public.gosvt_platform_school_class_workspace($1) as data',[ids.schoolA])).rows[0].data;
  assert.equal(workspace.school.id,ids.schoolA);
  assert.equal(workspace.school.name,'School A');
  assert.equal(workspace.counts.students,1);
  assert.equal(workspace.students.length,1);
  assert.equal(workspace.students[0].user_id,ids.studentA);
  assert.equal(workspace.classes.length,1);
  assert.equal(workspace.enrollments.length,1);
  assert.equal(workspace.enrollments[0].student_id,ids.studentA);
  await db.exec('reset role;');
  const audit=(await db.query("select action,target_id from public.platform_governance_audit where action='platform.school_class_workspace_viewed'")).rows;
  assert.equal(audit.length,1);
  assert.equal(audit[0].target_id,ids.schoolA);
 }finally{await db.close();}
});
