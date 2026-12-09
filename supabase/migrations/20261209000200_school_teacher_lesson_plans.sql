-- Teacher lesson-planning workspace, scoped to each active school assignment.
create table if not exists public.school_teacher_lesson_plans (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.virtual_schools(id) on delete cascade,
  class_id uuid not null,
  teacher_assignment_id uuid not null,
  title text not null check (char_length(btrim(title)) between 3 and 180),
  lesson_topic text not null default '' check (char_length(lesson_topic) <= 180),
  learning_objectives text not null default '' check (char_length(learning_objectives) <= 5000),
  prerequisites text not null default '' check (char_length(prerequisites) <= 3000),
  learning_situation text not null default '' check (char_length(learning_situation) <= 5000),
  lesson_steps text not null default '' check (char_length(lesson_steps) <= 10000),
  didactic_materials text not null default '' check (char_length(didactic_materials) <= 3000),
  assessment_method text not null default '' check (char_length(assessment_method) <= 5000),
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint school_teacher_lesson_plans_assignment_fk
    foreign key (teacher_assignment_id,class_id,school_id)
    references public.school_teacher_assignments(id,class_id,school_id) on delete cascade
);
create index if not exists school_teacher_lesson_plans_assignment_idx
  on public.school_teacher_lesson_plans(teacher_assignment_id,updated_at desc);
alter table public.school_teacher_lesson_plans enable row level security;
revoke all on public.school_teacher_lesson_plans from anon, authenticated;
grant select,insert,update,delete on public.school_teacher_lesson_plans to authenticated;
drop policy if exists school_teacher_lesson_plans_teacher_access on public.school_teacher_lesson_plans;
create policy school_teacher_lesson_plans_teacher_access
on public.school_teacher_lesson_plans for all to authenticated
using (
  created_by = (select auth.uid())
  and exists (
    select 1 from public.school_teacher_assignments sta
    where sta.id = school_teacher_lesson_plans.teacher_assignment_id
      and sta.class_id = school_teacher_lesson_plans.class_id
      and sta.school_id = school_teacher_lesson_plans.school_id
      and sta.teacher_id = (select auth.uid())
      and sta.status = 'active'
      and (select private.gosvt_is_school_member(sta.school_id, array['teacher']::text[]))
  )
)
with check (
  created_by = (select auth.uid())
  and exists (
    select 1 from public.school_teacher_assignments sta
    where sta.id = school_teacher_lesson_plans.teacher_assignment_id
      and sta.class_id = school_teacher_lesson_plans.class_id
      and sta.school_id = school_teacher_lesson_plans.school_id
      and sta.teacher_id = (select auth.uid())
      and sta.status = 'active'
      and (select private.gosvt_is_school_member(sta.school_id, array['teacher']::text[]))
  )
);
comment on table public.school_teacher_lesson_plans is
  'Private lesson-planning sheets owned by the teacher and restricted to the active school assignment.';
