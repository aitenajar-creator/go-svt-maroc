const test=require('node:test');
const assert=require('node:assert/strict');
const {source}=require('./helpers.cjs');
const {PGlite}=require('@electric-sql/pglite');

test('school class management operations are permission checked and audited',()=>{
 const sql=source('supabase/migrations/20261223214437_school_class_management_operations.sql');
 for(const name of [
  'gosvt_school_admin_create_class',
  'gosvt_school_admin_enroll_student',
  'gosvt_school_admin_withdraw_student',
  'gosvt_school_admin_assign_teacher',
  'gosvt_school_admin_end_teacher_assignment'
 ]) assert.match(sql,new RegExp('function public\\.'+name+'\\s*\\(','i'));
 assert.equal((sql.match(/school_class_management_not_authorized/g)||[]).length,5);
 assert.match(sql,/status='current'/i);
 assert.match(sql,/for update/i);
 assert.match(sql,/class_capacity_reached/i);
 assert.match(sql,/student_already_enrolled_in_another_class/i);
 assert.match(sql,/active_current_year_class_required/i);
 assert.match(sql,/for update/i);
 assert.match(sql,/active_school_student_required/i);
 assert.match(sql,/active_school_teacher_required/i);
 assert.match(sql,/invalid_study_level/i);
 assert.match(sql,/study_track_level_mismatch/i);
 assert.doesNotMatch(sql,/sm\.role in \('school_owner','school_admin','academic_director','coordinator'\)/i);
 assert.match(sql,/active_subject_required/i);
 assert.match(sql,/p_weekly_hours\*2<>trunc\(p_weekly_hours\*2\)/i);
 assert.match(sql,/meaningful_withdrawal_reason_required/i);
 assert.match(sql,/active_current_year_class_required/i);
 assert.match(sql,/meaningful_assignment_end_reason_required/i);
 assert.match(sql,/school_class_management_events_are_append_only/i);
 assert.match(sql,/drop policy if exists school_classes_manage/i);
 assert.match(sql,/drop policy if exists school_class_members_manage/i);
 assert.match(sql,/drop policy if exists school_teacher_assignments_manage/i);
 assert.match(sql,/revoke all on public\.school_classes,public\.school_class_members,public\.school_teacher_assignments\s+from public,anon,authenticated/i);
 assert.match(sql,/grant select on public\.school_classes,public\.school_class_members,public\.school_teacher_assignments\s+to authenticated/i);
 assert.match(sql,/revoke all on public\.school_class_management_events from public,anon,authenticated/i);
 assert.match(sql,/grant execute on function public\.gosvt_school_admin_create_class/i);
 assert.match(sql,/grant execute on function public\.gosvt_school_admin_enroll_student/i);
 assert.match(sql,/grant execute on function public\.gosvt_school_admin_assign_teacher/i);
});

test('school class management migration is registered after invitation foundation',()=>{
 const manifest=JSON.parse(source('supabase/project-manifest.json'));
 const migrations=manifest.projects.main.migrations;
 const invite=migrations.indexOf('20261223214435_school_membership_invitations.sql');
 const classes=migrations.indexOf('20261223214437_school_class_management_operations.sql');
 const batch=migrations.indexOf('20261223214439_school_class_management_batch_archive.sql');
 assert.ok(invite>=0 && classes>invite && batch>classes);
});

test('school admin interface wires all class operations in three languages',()=>{
 const html=source('school-admin.html');
 const js=source('school-admin.js');
 for(const id of ['create-class-form','enroll-student-form','assign-teacher-form','withdraw-student-form','end-assignment-form'])
  assert.match(html,new RegExp('id="'+id+'"'));
 for(const rpc of [
  'gosvt_school_admin_create_class',
  'gosvt_school_admin_enroll_student',
  'gosvt_school_admin_assign_teacher',
  'gosvt_school_admin_withdraw_student',
  'gosvt_school_admin_end_teacher_assignment'
 ]) assert.ok(js.includes(rpc), 'Missing UI RPC '+rpc);
 assert.match(html,/data-lang-ar=/);
 assert.match(html,/data-lang-fr=/);
 assert.match(html,/data-lang-en=/);
 assert.match(html,/id="class-operations-forms" class="class-forms hidden"/);
 assert.match(html,/audit-reason-dialog\.js\?v=20261230-audit-dialog-v1/);
 assert.match(html,/school-admin\.js\?v=20261230-audit-dialog-v1/);
 assert.match(js,/school_academic_years/);
 assert.match(js,/tutoring_subjects/);
 assert.match(js,/async function loadAllClassMembers/);
 assert.match(js,/rows\.filter\(x=>x\.membership_status==='active'\)/);
 assert.match(js,/eq\('class_id',classId\)/);
 assert.match(js,/enrolledIds\.has\(x\.user_id\)/);
 assert.match(js,/enrolledStudentIds\.has\(x\.user_id\)/);
 assert.match(js,/in\('class_id',classOpsClasses\.map\(x=>x\.id\)\)/);
 assert.match(js,/if\(\(years\.data\|\|\[\]\)\.length\)\$\('class-year'\)\.value=years\.data\[0\]\.id/);
 assert.match(js,/Confirm withdrawing this student from the class/);
 assert.match(js,/Confirm ending this assignment/);
});


test('school class operations enforce tenant, role, capacity and audit rules in isolated PostgreSQL',async()=>{
 const db=new PGlite();
 const ids={
  owner:'00000000-0000-0000-0000-000000000001',
  coordinator:'00000000-0000-0000-0000-000000000002',
  teacher:'00000000-0000-0000-0000-000000000003',
  student1:'00000000-0000-0000-0000-000000000004',
  student2:'00000000-0000-0000-0000-000000000005',
  school:'10000000-0000-0000-0000-000000000001',
  platformAdmin:'00000000-0000-0000-0000-000000000006',
  year:'20000000-0000-0000-0000-000000000001',
  department:'30000000-0000-0000-0000-000000000001',
  subject:'40000000-0000-0000-0000-000000000001'
 };
 const as=async(id)=>{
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
   alter table public.profiles add column role text not null default 'user';
   create or replace function public.gosvt_platform_admin() returns boolean language sql stable as 'select exists(select 1 from public.profiles where id=auth.uid() and role=''admin'')';
   create or replace function public.gosvt_platform_has_permission(p_permission text) returns boolean language sql stable as 'select false';
   create table public.virtual_schools(id uuid primary key,name text,status text not null);
   create table public.school_memberships(
    id uuid primary key default gen_random_uuid(),
    school_id uuid not null references public.virtual_schools(id),
    user_id uuid not null references public.profiles(id),
    role text not null,status text not null,
    unique(school_id,user_id,role),unique(school_id,user_id)
   );
   create table public.school_academic_years(
    id uuid primary key default gen_random_uuid(),school_id uuid not null references public.virtual_schools(id),
    name text not null,status text not null,starts_on date not null,ends_on date not null,
    unique(id,school_id)
   );
   create table public.school_departments(
    id uuid primary key default gen_random_uuid(),school_id uuid not null references public.virtual_schools(id),
    name text not null,unique(id,school_id)
   );
   create table public.tutoring_subjects(
    id uuid primary key,name text not null,is_active boolean not null default true
   );
   create table public.school_classes(
    id uuid primary key default gen_random_uuid(),school_id uuid not null,
    academic_year_id uuid not null,department_id uuid,
    name text not null,code text not null,study_level text not null,study_track text,
    capacity integer not null,status text not null default 'active',updated_at timestamptz not null default now(),
    unique(id,school_id),unique(school_id,academic_year_id,code),
    foreign key(academic_year_id,school_id) references public.school_academic_years(id,school_id),
    foreign key(department_id,school_id) references public.school_departments(id,school_id),
    check(study_track is null or
     (study_level='TC' and study_track in ('TCS','TCL')) or
     (study_level='1BAC' and study_track in ('1BACSE','1BACSM','1BACL')) or
     (study_level='2BAC' and study_track in ('2BACSVT','2BACSP','2BACSM'))
    )
   );
   create table public.school_class_members(
    id uuid primary key default gen_random_uuid(),school_id uuid not null,class_id uuid not null,
    student_id uuid not null,status text not null default 'active',enrolled_at date not null default current_date,
    unique(class_id,student_id),
    foreign key(class_id,school_id) references public.school_classes(id,school_id),
    foreign key(school_id,student_id) references public.school_memberships(school_id,user_id)
   );
   create table public.school_teacher_assignments(
    id uuid primary key default gen_random_uuid(),school_id uuid not null,class_id uuid not null,
    teacher_id uuid not null,subject_id uuid not null references public.tutoring_subjects(id),
    weekly_hours numeric(4,1) not null default 1,status text not null default 'active',
    unique(class_id,teacher_id,subject_id),
    foreign key(class_id,school_id) references public.school_classes(id,school_id),
    foreign key(school_id,teacher_id) references public.school_memberships(school_id,user_id)
   );
   insert into public.profiles(id,display_name,role) values
    ('${ids.owner}','Owner','user'),('${ids.coordinator}','Coordinator','user'),('${ids.teacher}','Teacher','user'),
    ('${ids.student1}','Student One','user'),('${ids.student2}','Student Two','user'),('${ids.platformAdmin}','Platform Admin','admin');
   insert into public.virtual_schools values('${ids.school}','Test School','active');
   insert into public.school_memberships(school_id,user_id,role,status) values
    ('${ids.school}','${ids.owner}','school_owner','active'),
    ('${ids.school}','${ids.coordinator}','coordinator','active'),
    ('${ids.school}','${ids.teacher}','teacher','active'),
    ('${ids.school}','${ids.student1}','student','active'),
    ('${ids.school}','${ids.student2}','student','active');
   insert into public.school_academic_years(id,school_id,name,status,starts_on,ends_on)
    values('${ids.year}','${ids.school}','2026/2027','current','2026-09-01','2027-06-30');
   insert into public.school_departments(id,school_id,name) values('${ids.department}','${ids.school}','Science');
   insert into public.tutoring_subjects(id,name,is_active) values('${ids.subject}','SVT',true);
   grant usage on schema public,auth,private to authenticated;
   grant execute on all functions in schema auth to authenticated;
   grant select,insert,update,delete on public.school_classes,public.school_class_members,public.school_teacher_assignments to authenticated;
  `);
  await db.exec(source('supabase/migrations/20261223214437_school_class_management_operations.sql'));
  await db.exec(source('supabase/migrations/20261223214439_school_class_management_batch_archive.sql'));
  await as(ids.owner);
  await assert.rejects(
   db.query("insert into public.school_classes(school_id,academic_year_id,name,code,study_level,capacity) values($1,$2,'Direct write','DIRECT','TC',30)",[ids.school,ids.year]),
   /permission denied/
  );
  await assert.rejects(
   db.query("insert into public.school_class_members(school_id,class_id,student_id) values($1,$2,$3)",[ids.school,'50000000-0000-0000-0000-000000000001',ids.student1]),
   /permission denied/
  );
  await assert.rejects(
   db.query("insert into public.school_teacher_assignments(school_id,class_id,teacher_id,subject_id) values($1,$2,$3,$4)",[ids.school,'50000000-0000-0000-0000-000000000001',ids.teacher,ids.subject]),
   /permission denied/
  );
  await as(ids.coordinator);
  await assert.rejects(
   db.query("select public.gosvt_school_admin_create_class($1,$2,$3,$4,$5,$6,$7,$8)",
    [ids.school,ids.year,'Class denied','DENIED','TC','TCS',30,null]),
   /school_class_management_not_authorized/
  );
  await as(ids.owner);
  await assert.rejects(
   db.query("select public.gosvt_school_admin_create_class($1,$2,$3,$4,$5,$6,$7,$8)",
    [ids.school,ids.year,'Wrong track','WRONG','TC','2BACSVT',30,null]),
   /study_track_level_mismatch/
  );
  const first=(await db.query(
   "select public.gosvt_school_admin_create_class($1,$2,$3,$4,$5,$6,$7,$8) as id",
   [ids.school,ids.year,'2BAC SVT 1','2SVT1','2BAC','2BACSVT',1,ids.department]
  )).rows[0].id;
  const second=(await db.query(
   "select public.gosvt_school_admin_create_class($1,$2,$3,$4,$5,$6,$7,$8) as id",
   [ids.school,ids.year,'2BAC SVT 2','2SVT2','2BAC','2BACSVT',30,null]
  )).rows[0].id;
  await db.query('select public.gosvt_school_admin_enroll_student($1,$2,$3)',[ids.school,first,ids.student1]);
  await assert.rejects(
   db.query('select public.gosvt_school_admin_enroll_student($1,$2,$3)',[ids.school,first,ids.student2]),
   /class_capacity_reached/
  );
  await assert.rejects(
   db.query('select public.gosvt_school_admin_enroll_student($1,$2,$3)',[ids.school,second,ids.student1]),
   /student_already_enrolled_in_another_class/
  );
  await assert.rejects(
   db.query('select public.gosvt_school_admin_assign_teacher($1,$2,$3,$4,$5)',[ids.school,first,ids.teacher,ids.subject,0.3]),
   /invalid_weekly_hours/
  );
  const assignment=(await db.query(
   'select public.gosvt_school_admin_assign_teacher($1,$2,$3,$4,$5) as id',
   [ids.school,first,ids.teacher,ids.subject,2.5]
  )).rows[0].id;
  await assert.rejects(
   db.query('select public.gosvt_school_admin_withdraw_student($1,$2,$3,$4)',[ids.school,first,ids.student1,'no']),
   /meaningful_withdrawal_reason_required/
  );
  await db.query(
   'select public.gosvt_school_admin_withdraw_student($1,$2,$3,$4)',
   [ids.school,first,ids.student1,'Transfer requested']
  );
  await db.query('select public.gosvt_school_admin_enroll_student($1,$2,$3)',[ids.school,second,ids.student1]);
  await assert.rejects(
   db.query('select public.gosvt_school_admin_end_teacher_assignment($1,$2,$3)',[ids.school,assignment,'no']),
   /meaningful_assignment_end_reason_required/
  );
  await db.query(
   'select public.gosvt_school_admin_end_teacher_assignment($1,$2,$3)',
   [ids.school,assignment,'Teacher reassigned']
  );
  await db.query('select public.gosvt_school_admin_enroll_students($1,$2,$3::uuid[])',[ids.school,second,[ids.student2]]);
  await as(ids.platformAdmin);
  const platformClass=(await db.query("select public.gosvt_school_admin_create_class($1,$2,'Platform class','PLATFORM','TC','TCS',30,null) as id",[ids.school,ids.year])).rows[0].id;
  await db.query('select public.gosvt_school_admin_archive_class($1,$2,$3)',[ids.school,platformClass,'Platform test class archived']);
  await db.exec('reset role;');
  const events=(await db.query('select event_type from public.school_class_management_events')).rows.map(x=>x.event_type).sort();
  assert.deepEqual(events,['class_created','class_created','class_created','student_enrolled','student_enrolled','student_enrolled','student_withdrawn','teacher_assigned','teacher_assignment_ended','class_archived'].sort());
  const member=(await db.query("select class_id,status from public.school_class_members where student_id=$1 and status='active'",[ids.student1])).rows[0];
  assert.equal(member.class_id,second);assert.equal(member.status,'active');
  const state=(await db.query('select status,weekly_hours from public.school_teacher_assignments where id=$1',[assignment])).rows[0];
  assert.equal(state.status,'ended');assert.equal(Number(state.weekly_hours),2.5);
 }finally{await db.close();}
});
