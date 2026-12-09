-- Class-scoped didactic resources published by assigned teachers.
create table if not exists public.school_class_resources (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.virtual_schools(id) on delete cascade,
  class_id uuid not null,
  teacher_assignment_id uuid not null,
  title text not null check (char_length(trim(title)) between 3 and 180),
  lesson_topic text not null default '' check (char_length(lesson_topic) <= 180),
  description text not null default '' check (char_length(description) <= 3000),
  resource_type text not null default 'link'
    check (resource_type in ('document','video','simulation','article','link')),
  resource_url text not null check (
    char_length(resource_url) between 8 and 2048
    and resource_url ~* '^https?://'
  ),
  is_published boolean not null default false,
  created_by uuid not null default auth.uid() references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint school_class_resources_assignment_fk
    foreign key (teacher_assignment_id,class_id,school_id)
    references public.school_teacher_assignments(id,class_id,school_id) on delete cascade
);
create index if not exists school_class_resources_class_published_idx
  on public.school_class_resources(school_id,class_id,is_published,created_at desc);
create index if not exists school_class_resources_assignment_idx
  on public.school_class_resources(teacher_assignment_id,created_at desc);
alter table public.school_class_resources enable row level security;
grant select,insert,update,delete on public.school_class_resources to authenticated;
grant all on public.school_class_resources to service_role;
create policy school_class_resources_read on public.school_class_resources
for select to authenticated using (
  exists (
    select 1 from public.school_teacher_assignments sta
    where sta.id=school_class_resources.teacher_assignment_id
      and sta.school_id=school_class_resources.school_id
      and sta.class_id=school_class_resources.class_id
      and sta.teacher_id=(select auth.uid())
      and sta.status='active'
      and (select private.gosvt_is_school_member(sta.school_id,array['teacher']::text[]))
  )
  or (
    is_published
    and exists (
      select 1 from public.school_class_members scm
      where scm.school_id=school_class_resources.school_id
        and scm.class_id=school_class_resources.class_id
        and scm.student_id=(select auth.uid())
        and scm.status='active'
        and (select private.gosvt_is_school_member(scm.school_id,array['student']::text[]))
    )
  )
  or (
    (select private.gosvt_is_school_member(school_id,array['school_owner','school_admin','academic_director','coordinator']::text[]))
  )
);
create policy school_class_resources_insert on public.school_class_resources
for insert to authenticated with check (
  created_by=(select auth.uid())
  and exists (
    select 1 from public.school_teacher_assignments sta
    where sta.id=school_class_resources.teacher_assignment_id
      and sta.school_id=school_class_resources.school_id
      and sta.class_id=school_class_resources.class_id
      and sta.teacher_id=(select auth.uid())
      and sta.status='active'
      and (select private.gosvt_is_school_member(sta.school_id,array['teacher']::text[]))
  )
);
create policy school_class_resources_update on public.school_class_resources
for update to authenticated using (
  exists (
    select 1 from public.school_teacher_assignments sta
    where sta.id=school_class_resources.teacher_assignment_id
      and sta.school_id=school_class_resources.school_id
      and sta.class_id=school_class_resources.class_id
      and sta.teacher_id=(select auth.uid())
      and sta.status='active'
      and (select private.gosvt_is_school_member(sta.school_id,array['teacher']::text[]))
  )
) with check (
  exists (
    select 1 from public.school_teacher_assignments sta
    where sta.id=school_class_resources.teacher_assignment_id
      and sta.school_id=school_class_resources.school_id
      and sta.class_id=school_class_resources.class_id
      and sta.teacher_id=(select auth.uid())
      and sta.status='active'
      and (select private.gosvt_is_school_member(sta.school_id,array['teacher']::text[]))
  )
);
create policy school_class_resources_delete on public.school_class_resources
for delete to authenticated using (
  exists (
    select 1 from public.school_teacher_assignments sta
    where sta.id=school_class_resources.teacher_assignment_id
      and sta.school_id=school_class_resources.school_id
      and sta.class_id=school_class_resources.class_id
      and sta.teacher_id=(select auth.uid())
      and sta.status='active'
      and (select private.gosvt_is_school_member(sta.school_id,array['teacher']::text[]))
  )
);
comment on table public.school_class_resources is
  'Didactic links shared by an assigned teacher with the active learners of one school class.';
