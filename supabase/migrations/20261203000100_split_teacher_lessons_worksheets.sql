-- Separate lesson resources from pedagogical worksheets in the teacher community.
-- Existing files remain in private storage; only their category metadata changes.
alter table public.teacher_community_resources
  drop constraint if exists teacher_community_resources_category_check;

alter table public.teacher_community_resources
  add constraint teacher_community_resources_category_check
  check (category in (
    'curriculum','lesson','worksheet','presentation','assessment',
    'exam','correction','planning','professional','training','other'
  ));

update public.teacher_community_resources
set category = 'worksheet',
    updated_at = now()
where category = 'lesson'
  and lower(coalesce(description, '')) like 'مصدر الموقع: fiches/%';
