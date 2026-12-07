-- Private course resources for paid tutoring offers.
-- Students receive access only after manager approval and verified payment.
create table if not exists public.tutoring_course_resources (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.tutoring_courses(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 2 and 160),
  description text not null default '' check (char_length(description) <= 1200),
  resource_type text not null check (resource_type in ('file','link')),
  file_path text,
  file_name text,
  mime_type text,
  file_size_bytes bigint,
  external_url text,
  is_published boolean not null default true,
  created_by uuid not null references public.profiles(id) on delete restrict default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (resource_type = 'file'
      and file_path is not null and char_length(file_path) between 1 and 500
      and file_name is not null and char_length(file_name) between 1 and 180
      and external_url is null
      and (file_size_bytes is null or file_size_bytes between 1 and 26214400))
    or
    (resource_type = 'link'
      and external_url is not null
      and external_url ~ '^https://'
      and char_length(external_url) <= 2000
      and file_path is null and file_name is null and mime_type is null and file_size_bytes is null)
  )
);
create index if not exists tutoring_course_resources_course_idx
  on public.tutoring_course_resources(course_id, is_published, created_at desc);

alter table public.tutoring_course_resources enable row level security;
revoke all on public.tutoring_course_resources from public, anon, authenticated;
grant select, insert, update, delete on public.tutoring_course_resources to authenticated;
grant all on public.tutoring_course_resources to service_role;

drop policy if exists tutoring_course_resources_read_related on public.tutoring_course_resources;
create policy tutoring_course_resources_read_related
on public.tutoring_course_resources for select to authenticated
using (
  (select public.gosvt_tutoring_is_admin())
  or exists (
    select 1 from public.tutoring_courses c
    where c.id = course_id and c.teacher_id = (select auth.uid())
  )
  or (
    is_published
    and exists (
      select 1 from public.tutoring_enrollments e
      where e.course_id = tutoring_course_resources.course_id
        and e.student_id = (select auth.uid())
        and e.status in ('active','completed')
    )
  )
);

drop policy if exists tutoring_course_resources_teacher_insert on public.tutoring_course_resources;
create policy tutoring_course_resources_teacher_insert
on public.tutoring_course_resources for insert to authenticated
with check (
  created_by = (select auth.uid())
  and (
    (select public.gosvt_tutoring_is_admin())
    or exists (
      select 1 from public.tutoring_courses c
      where c.id = course_id and c.teacher_id = (select auth.uid())
    )
  )
);

drop policy if exists tutoring_course_resources_teacher_update on public.tutoring_course_resources;
create policy tutoring_course_resources_teacher_update
on public.tutoring_course_resources for update to authenticated
using (
  (select public.gosvt_tutoring_is_admin())
  or exists (
    select 1 from public.tutoring_courses c
    where c.id = course_id and c.teacher_id = (select auth.uid())
  )
)
with check (
  (select public.gosvt_tutoring_is_admin())
  or exists (
    select 1 from public.tutoring_courses c
    where c.id = course_id and c.teacher_id = (select auth.uid())
  )
);

drop policy if exists tutoring_course_resources_teacher_delete on public.tutoring_course_resources;
create policy tutoring_course_resources_teacher_delete
on public.tutoring_course_resources for delete to authenticated
using (
  (select public.gosvt_tutoring_is_admin())
  or exists (
    select 1 from public.tutoring_courses c
    where c.id = course_id and c.teacher_id = (select auth.uid())
  )
);

-- Enrolled students may read their own archived course details too, so they can
-- continue using the learning resources attached to a completed course.
drop policy if exists tutoring_courses_catalog_read on public.tutoring_courses;
create policy tutoring_courses_catalog_read on public.tutoring_courses
for select to authenticated
using (
  status = 'published'
  or teacher_id = (select auth.uid())
  or (select public.gosvt_tutoring_is_admin())
  or exists (
    select 1 from public.tutoring_enrollments e
    where e.course_id = tutoring_courses.id
      and e.student_id = (select auth.uid())
      and e.status in ('active','completed')
  )
);

-- Private storage: each object path is course_id/resource_id/filename.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'tutoring-course-resources',
  'tutoring-course-resources',
  false,
  26214400,
  array[
    'application/pdf',
    'image/jpeg','image/png','image/webp',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'video/mp4','video/webm'
  ]
)
on conflict (id) do update set
  public = false,
  file_size_limit = 26214400,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists tutoring_course_resource_upload on storage.objects;
create policy tutoring_course_resource_upload on storage.objects
for insert to authenticated
with check (
  bucket_id = 'tutoring-course-resources'
  and (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and exists (
    select 1 from public.tutoring_courses c
    where c.id::text = (storage.foldername(name))[1]
      and (
        c.teacher_id = (select auth.uid())
        or (select public.gosvt_tutoring_is_admin())
      )
  )
);

drop policy if exists tutoring_course_resource_read on storage.objects;
create policy tutoring_course_resource_read on storage.objects
for select to authenticated
using (
  bucket_id = 'tutoring-course-resources'
  and exists (
    select 1
    from public.tutoring_course_resources r
    join public.tutoring_courses c on c.id = r.course_id
    where r.file_path = name
      and r.id::text = (storage.foldername(name))[2]
      and r.course_id::text = (storage.foldername(name))[1]
      and (
        (select public.gosvt_tutoring_is_admin())
        or c.teacher_id = (select auth.uid())
        or (
          r.is_published
          and exists (
            select 1 from public.tutoring_enrollments e
            where e.course_id = r.course_id
              and e.student_id = (select auth.uid())
              and e.status in ('active','completed')
          )
        )
      )
  )
);

drop policy if exists tutoring_course_resource_delete on storage.objects;
create policy tutoring_course_resource_delete on storage.objects
for delete to authenticated
using (
  bucket_id = 'tutoring-course-resources'
  and exists (
    select 1 from public.tutoring_courses c
    where c.id::text = (storage.foldername(name))[1]
      and (
        c.teacher_id = (select auth.uid())
        or (select public.gosvt_tutoring_is_admin())
      )
  )
);

comment on table public.tutoring_course_resources is
  'Private teaching files and external HTTPS resources attached to paid tutoring courses; visible to active/completed enrollees after payment approval.';
