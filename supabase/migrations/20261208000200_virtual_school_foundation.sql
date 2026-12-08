-- Virtual school foundation for GO SVT Maroc.
-- Additive migration: preserves the existing free learning space and paid-tutoring workflows.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create table if not exists public.virtual_schools (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 3 and 140),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 100),
  description text not null default '' check (char_length(description) <= 2000),
  logo_url text,
  contact_email text,
  timezone text not null default 'Africa/Casablanca',
  status text not null default 'draft' check (status in ('draft','active','suspended','archived')),
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.virtual_schools(name,slug,description,status)
values ('مدرسة GO SVT Maroc الافتراضية','go-svt-maroc','المؤسسة الافتراضية الرئيسية لمنصة GO SVT Maroc','active')
on conflict (slug) do nothing;

create table if not exists public.school_memberships (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.virtual_schools(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('school_owner','school_admin','academic_director','finance_manager','coordinator','teacher','student','guardian')),
  status text not null default 'active' check (status in ('invited','active','suspended','left')),
  joined_at timestamptz not null default now(),
  invited_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id,user_id),
  unique (school_id,user_id,role)
);
create index if not exists school_memberships_user_idx on public.school_memberships(user_id,status);
create index if not exists school_memberships_school_role_idx on public.school_memberships(school_id,role,status);

-- This narrowly scoped helper reads membership rows for RLS checks. It always
-- binds the lookup to auth.uid(); it is private, non-publicly executable, and
-- does not return membership data.
create or replace function private.gosvt_is_school_member(p_school_id uuid,p_roles text[] default null)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1
    from public.school_memberships sm
    where sm.school_id = p_school_id
      and sm.user_id = auth.uid()
      and sm.status = 'active'
      and (p_roles is null or sm.role = any(p_roles))
  );
$$;
revoke all on function private.gosvt_is_school_member(uuid,text[]) from public, anon;
grant execute on function private.gosvt_is_school_member(uuid,text[]) to authenticated;

create table if not exists public.school_academic_years (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.virtual_schools(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 4 and 40),
  starts_on date not null,
  ends_on date not null,
  status text not null default 'planned' check (status in ('planned','current','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id,name),
  unique (id,school_id),
  check (ends_on > starts_on)
);
create unique index if not exists school_one_current_academic_year
  on public.school_academic_years(school_id) where status='current';

create table if not exists public.school_departments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.virtual_schools(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 100),
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 100),
  coordinator_id uuid references public.profiles(id) on delete set null,
  description text not null default '' check (char_length(description) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id,slug),
  unique (id,school_id)
);

create table if not exists public.school_classes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.virtual_schools(id) on delete cascade,
  academic_year_id uuid not null,
  department_id uuid,
  name text not null check (char_length(trim(name)) between 2 and 100),
  code text not null check (char_length(trim(code)) between 2 and 40),
  study_level text not null check (char_length(trim(study_level)) between 1 and 40),
  study_track text check (study_track is null or char_length(trim(study_track)) between 1 and 50),
  capacity integer not null default 30 check (capacity between 1 and 500),
  homeroom_teacher_id uuid references public.profiles(id) on delete set null,
  status text not null default 'active' check (status in ('active','paused','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id,academic_year_id,code),
  unique (id,school_id),
  foreign key (academic_year_id,school_id) references public.school_academic_years(id,school_id) on delete cascade,
  foreign key (department_id,school_id) references public.school_departments(id,school_id) on delete restrict,
  check (
    study_track is null
    or (study_level='TC' and study_track in ('TCS','TCL'))
    or (study_level='1BAC' and study_track in ('1BACSE','1BACSM','1BACL'))
    or (study_level='2BAC' and study_track in ('2BACSVT','2BACSP','2BACSM'))
  )
);
create index if not exists school_classes_year_idx on public.school_classes(school_id,academic_year_id,status);

create table if not exists public.school_class_members (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  class_id uuid not null,
  student_id uuid not null,
  membership_role text not null default 'student' check (membership_role='student'),
  status text not null default 'active' check (status in ('active','transferred','withdrawn')),
  enrolled_at date not null default current_date,
  created_at timestamptz not null default now(),
  unique (class_id,student_id),
  foreign key (class_id,school_id) references public.school_classes(id,school_id) on delete cascade,
  foreign key (school_id,student_id,membership_role) references public.school_memberships(school_id,user_id,role) on delete cascade
);
create index if not exists school_class_members_student_idx on public.school_class_members(student_id,status);

create table if not exists public.school_teacher_assignments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  class_id uuid not null,
  teacher_id uuid not null,
  subject_id uuid not null references public.tutoring_subjects(id) on delete restrict,
  membership_role text not null default 'teacher' check (membership_role='teacher'),
  weekly_hours numeric(4,1) not null default 1 check (weekly_hours > 0 and weekly_hours <= 40),
  status text not null default 'active' check (status in ('active','paused','ended')),
  created_at timestamptz not null default now(),
  unique (class_id,teacher_id,subject_id),
  unique (id,class_id,school_id),
  foreign key (class_id,school_id) references public.school_classes(id,school_id) on delete cascade,
  foreign key (school_id,teacher_id,membership_role) references public.school_memberships(school_id,user_id,role) on delete cascade
);
create index if not exists school_teacher_assignments_teacher_idx on public.school_teacher_assignments(teacher_id,status);

create table if not exists public.school_timetable_entries (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  class_id uuid not null,
  teacher_assignment_id uuid not null,
  weekday smallint not null check (weekday between 0 and 6),
  starts_at time not null,
  ends_at time not null,
  room_label text not null default 'قاعة افتراضية' check (char_length(room_label) <= 100),
  delivery_mode text not null default 'virtual' check (delivery_mode in ('virtual','onsite','hybrid')),
  meeting_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (class_id,school_id) references public.school_classes(id,school_id) on delete cascade,
  foreign key (teacher_assignment_id,class_id,school_id) references public.school_teacher_assignments(id,class_id,school_id) on delete cascade,
  check (ends_at > starts_at),
  check (meeting_url is null or meeting_url ~ '^https://')
);
create index if not exists school_timetable_class_idx on public.school_timetable_entries(class_id,weekday,starts_at) where is_active;
create index if not exists school_timetable_teacher_idx on public.school_timetable_entries(teacher_assignment_id,weekday,starts_at) where is_active;

-- Attach the existing paid tutoring catalogue to a school without breaking
-- legacy course creation; new course forms can explicitly choose a school.
alter table public.tutoring_courses
  add column if not exists school_id uuid references public.virtual_schools(id) on delete restrict,
  add column if not exists class_id uuid;
update public.tutoring_courses
set school_id=(select id from public.virtual_schools where slug='go-svt-maroc')
where school_id is null;
alter table public.tutoring_courses alter column school_id set not null;
alter table public.tutoring_courses
  add constraint tutoring_courses_class_school_fk
  foreign key (class_id,school_id) references public.school_classes(id,school_id) on delete restrict;
create index if not exists tutoring_courses_school_idx on public.tutoring_courses(school_id,status,study_level,study_track);

create or replace function private.gosvt_set_default_tutoring_school()
returns trigger
language plpgsql
security definer
set search_path = ''
as $school_default$
begin
  if new.school_id is null then
    select vs.id into new.school_id
    from public.virtual_schools vs
    where vs.slug='go-svt-maroc' and vs.status='active'
    limit 1;
  end if;
  if new.school_id is null then
    raise exception 'tutoring_school_required';
  end if;
  return new;
end;
$school_default$;
revoke all on function private.gosvt_set_default_tutoring_school() from public,anon,authenticated;
drop trigger if exists tutoring_courses_default_school on public.tutoring_courses;
create trigger tutoring_courses_default_school
before insert on public.tutoring_courses
for each row execute function private.gosvt_set_default_tutoring_school();

-- Replace the legacy catalogue/request policies with school-scoped access.
-- Course policy does not consult enrollments, preventing an RLS cycle.
drop policy if exists tutoring_courses_catalog_read on public.tutoring_courses;
create policy tutoring_courses_catalog_read on public.tutoring_courses
for select to authenticated
using (
  teacher_id=(select auth.uid())
  or (select public.gosvt_tutoring_is_admin())
  or (select private.gosvt_is_school_member(school_id,null))
  or (
    status='published'
    and exists (
      select 1
      from public.student_academic_profiles ap
      join public.school_memberships sm
        on sm.user_id=ap.student_id
       and sm.school_id=tutoring_courses.school_id
       and sm.role='student'
       and sm.status='active'
      where ap.student_id=(select auth.uid())
        and ap.study_level=tutoring_courses.study_level
        and (tutoring_courses.study_track is null or ap.study_track=tutoring_courses.study_track)
    )
  )
);

drop policy if exists tutoring_enrollments_student_request on public.tutoring_enrollments;
create policy tutoring_enrollments_student_request on public.tutoring_enrollments
for insert to authenticated
with check (
  student_id=(select auth.uid())
  and status='pending_review'
  and exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='student')
  and exists (
    select 1
    from public.tutoring_courses c
    join public.student_academic_profiles ap on ap.student_id=(select auth.uid())
    join public.school_memberships sm
      on sm.user_id=ap.student_id and sm.school_id=c.school_id
     and sm.role='student' and sm.status='active'
    where c.id=course_id and c.status='published'
      and c.study_level=ap.study_level
      and (c.study_track is null or c.study_track=ap.study_track)
  )
);

-- RLS on all school administration data.
alter table public.virtual_schools enable row level security;
alter table public.school_memberships enable row level security;
alter table public.school_academic_years enable row level security;
alter table public.school_departments enable row level security;
alter table public.school_classes enable row level security;
alter table public.school_class_members enable row level security;
alter table public.school_teacher_assignments enable row level security;
alter table public.school_timetable_entries enable row level security;

revoke all on public.virtual_schools,public.school_memberships,public.school_academic_years,
  public.school_departments,public.school_classes,public.school_class_members,
  public.school_teacher_assignments,public.school_timetable_entries
from public,anon,authenticated;
grant select,insert,update,delete on public.virtual_schools,public.school_memberships,
  public.school_academic_years,public.school_departments,public.school_classes,
  public.school_class_members,public.school_teacher_assignments,public.school_timetable_entries
to authenticated;
grant all on public.virtual_schools,public.school_memberships,public.school_academic_years,
  public.school_departments,public.school_classes,public.school_class_members,
  public.school_teacher_assignments,public.school_timetable_entries to service_role;

create policy virtual_schools_read on public.virtual_schools
for select to authenticated
using ((select public.gosvt_tutoring_is_admin()) or (select private.gosvt_is_school_member(id,null)));
create policy virtual_schools_admin_write on public.virtual_schools
for all to authenticated
using ((select public.gosvt_tutoring_is_admin()))
with check ((select public.gosvt_tutoring_is_admin()));

create policy school_memberships_read on public.school_memberships
for select to authenticated
using (
  user_id=(select auth.uid())
  or (select public.gosvt_tutoring_is_admin())
  or (select private.gosvt_is_school_member(school_id,array['school_owner','school_admin','academic_director','finance_manager','coordinator']))
);
create policy school_memberships_admin_write on public.school_memberships
for all to authenticated
using (
  (select public.gosvt_tutoring_is_admin())
  or (select private.gosvt_is_school_member(school_id,array['school_owner','school_admin']))
)
with check (
  (select public.gosvt_tutoring_is_admin())
  or (
    (select private.gosvt_is_school_member(school_id,array['school_owner','school_admin']))
    and role <> 'school_owner'
  )
);

create policy school_academic_years_read on public.school_academic_years
for select to authenticated
using ((select public.gosvt_tutoring_is_admin()) or (select private.gosvt_is_school_member(school_id,null)));
create policy school_academic_years_manage on public.school_academic_years
for all to authenticated
using (
  (select public.gosvt_tutoring_is_admin())
  or (select private.gosvt_is_school_member(school_id,array['school_owner','school_admin','academic_director']))
)
with check (
  (select public.gosvt_tutoring_is_admin())
  or (select private.gosvt_is_school_member(school_id,array['school_owner','school_admin','academic_director']))
);

create policy school_departments_read on public.school_departments
for select to authenticated
using ((select public.gosvt_tutoring_is_admin()) or (select private.gosvt_is_school_member(school_id,null)));
create policy school_departments_manage on public.school_departments
for all to authenticated
using (
  (select public.gosvt_tutoring_is_admin())
  or (select private.gosvt_is_school_member(school_id,array['school_owner','school_admin','academic_director']))
)
with check (
  (select public.gosvt_tutoring_is_admin())
  or (select private.gosvt_is_school_member(school_id,array['school_owner','school_admin','academic_director']))
);

create policy school_classes_read on public.school_classes
for select to authenticated
using ((select public.gosvt_tutoring_is_admin()) or (select private.gosvt_is_school_member(school_id,null)));
create policy school_classes_manage on public.school_classes
for all to authenticated
using (
  (select public.gosvt_tutoring_is_admin())
  or (select private.gosvt_is_school_member(school_id,array['school_owner','school_admin','academic_director','coordinator']))
)
with check (
  (select public.gosvt_tutoring_is_admin())
  or (select private.gosvt_is_school_member(school_id,array['school_owner','school_admin','academic_director','coordinator']))
);

create policy school_class_members_read on public.school_class_members
for select to authenticated
using (
  student_id=(select auth.uid())
  or (select public.gosvt_tutoring_is_admin())
  or (select private.gosvt_is_school_member(school_id,array['school_owner','school_admin','academic_director','coordinator','teacher']))
);
create policy school_class_members_manage on public.school_class_members
for all to authenticated
using (
  (select public.gosvt_tutoring_is_admin())
  or (select private.gosvt_is_school_member(school_id,array['school_owner','school_admin','academic_director','coordinator']))
)
with check (
  (select public.gosvt_tutoring_is_admin())
  or (select private.gosvt_is_school_member(school_id,array['school_owner','school_admin','academic_director','coordinator']))
);

create policy school_teacher_assignments_read on public.school_teacher_assignments
for select to authenticated
using (
  teacher_id=(select auth.uid())
  or (select public.gosvt_tutoring_is_admin())
  or (select private.gosvt_is_school_member(school_id,array['school_owner','school_admin','academic_director','coordinator']))
);
create policy school_teacher_assignments_manage on public.school_teacher_assignments
for all to authenticated
using (
  (select public.gosvt_tutoring_is_admin())
  or (select private.gosvt_is_school_member(school_id,array['school_owner','school_admin','academic_director','coordinator']))
)
with check (
  (select public.gosvt_tutoring_is_admin())
  or (select private.gosvt_is_school_member(school_id,array['school_owner','school_admin','academic_director','coordinator']))
);

create policy school_timetable_read on public.school_timetable_entries
for select to authenticated
using (
  (select public.gosvt_tutoring_is_admin())
  or (select private.gosvt_is_school_member(school_id,null))
);
create policy school_timetable_manage on public.school_timetable_entries
for all to authenticated
using (
  (select public.gosvt_tutoring_is_admin())
  or (select private.gosvt_is_school_member(school_id,array['school_owner','school_admin','academic_director','coordinator']))
)
with check (
  (select public.gosvt_tutoring_is_admin())
  or (select private.gosvt_is_school_member(school_id,array['school_owner','school_admin','academic_director','coordinator']))
);

comment on table public.virtual_schools is 'Tenant registry for independently managed virtual schools.';
comment on table public.school_memberships is 'Per-school roles and membership status; one account may belong to multiple schools.';
comment on table public.school_academic_years is 'School-specific academic years and active-year lifecycle.';
comment on table public.school_classes is 'School classes grouped by academic year, level, track and department.';
comment on table public.school_class_members is 'Student roster membership in a school class.';
comment on table public.school_teacher_assignments is 'Teacher-to-class subject assignments within one school.';
comment on table public.school_timetable_entries is 'Recurring weekly timetable entries for virtual, onsite or hybrid classes.';
