-- Private file uploads for class-scoped didactic resources.
alter table public.school_class_resources
  add column if not exists storage_path text,
  add column if not exists file_name text,
  add column if not exists file_size bigint,
  add column if not exists mime_type text;
alter table public.school_class_resources alter column resource_url drop not null;
alter table public.school_class_resources
  drop constraint if exists school_class_resources_resource_url_check;
alter table public.school_class_resources
  add constraint school_class_resources_source_check check (
    (resource_url is not null and storage_path is null)
    or (resource_url is null and storage_path is not null)
  );
alter table public.school_class_resources
  add constraint school_class_resources_file_metadata_check check (
    (storage_path is null and file_name is null and file_size is null and mime_type is null)
    or (storage_path is not null and file_name is not null and file_size between 1 and 52428800 and mime_type is not null)
  );

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values (
  'school-class-resources',
  'school-class-resources',
  false,
  52428800,
  array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain',
    'image/jpeg','image/png','image/webp',
    'video/mp4','video/webm',
    'audio/mpeg','audio/mp4'
  ]::text[]
)
on conflict (id) do update set
  name=excluded.name,
  public=false,
  file_size_limit=excluded.file_size_limit,
  allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists school_class_resources_storage_insert on storage.objects;
create policy school_class_resources_storage_insert
on storage.objects for insert to authenticated
with check (
  bucket_id='school-class-resources'
  and exists (
    select 1 from public.school_teacher_assignments sta
    where sta.id::text=(storage.foldername(name))[2]
      and sta.school_id::text=(storage.foldername(name))[1]
      and sta.teacher_id=(select auth.uid())
      and sta.status='active'
      and (select private.gosvt_is_school_member(sta.school_id,array['teacher']::text[]))
  )
);

drop policy if exists school_class_resources_storage_select on storage.objects;
create policy school_class_resources_storage_select
on storage.objects for select to authenticated
using (
  bucket_id='school-class-resources'
  and exists (
    select 1
    from public.school_class_resources r
    where r.storage_path=objects.name
      and (
        exists (
          select 1 from public.school_teacher_assignments sta
          where sta.id=r.teacher_assignment_id
            and sta.school_id=r.school_id
            and sta.class_id=r.class_id
            and sta.teacher_id=(select auth.uid())
            and sta.status='active'
            and (select private.gosvt_is_school_member(sta.school_id,array['teacher']::text[]))
        )
        or (
          r.is_published
          and exists (
            select 1 from public.school_class_members scm
            where scm.school_id=r.school_id
              and scm.class_id=r.class_id
              and scm.student_id=(select auth.uid())
              and scm.status='active'
              and (select private.gosvt_is_school_member(scm.school_id,array['student']::text[]))
          )
        )
      )
  )
);

drop policy if exists school_class_resources_storage_delete on storage.objects;
create policy school_class_resources_storage_delete
on storage.objects for delete to authenticated
using (
  bucket_id='school-class-resources'
  and exists (
    select 1 from public.school_teacher_assignments sta
    where sta.id::text=(storage.foldername(name))[2]
      and sta.school_id::text=(storage.foldername(name))[1]
      and sta.teacher_id=(select auth.uid())
      and sta.status='active'
      and (select private.gosvt_is_school_member(sta.school_id,array['teacher']::text[]))
  )
);
comment on column public.school_class_resources.storage_path is
  'Private Supabase Storage object path; students receive short-lived signed URLs only while enrolled and the resource is published.';
