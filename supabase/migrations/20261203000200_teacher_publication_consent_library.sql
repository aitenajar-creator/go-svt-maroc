-- Curated public publication flow for teacher-community resources.
-- Original teacher-community objects remain in the private bucket.
-- Only explicit author consent plus an administrator approval copies a file
-- into the separate public bucket.

create table if not exists public.teacher_publication_requests (
  id uuid primary key default gen_random_uuid(),
  resource_id uuid not null unique references public.teacher_community_resources(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  consent_version text not null default '2026-12-03',
  consent_at timestamptz not null,
  status text not null default 'pending'
    check (status in ('pending','approved','rejected','withdrawn')),
  review_note text not null default '',
  reviewed_at timestamptz,
  reviewer_id uuid references auth.users(id) on delete set null,
  public_object_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'approved') = (public_object_path is not null))
);

create index if not exists teacher_publication_requests_status_created_idx
  on public.teacher_publication_requests(status, created_at desc);
create index if not exists teacher_publication_requests_owner_idx
  on public.teacher_publication_requests(owner_id, created_at desc);

alter table public.teacher_publication_requests enable row level security;
revoke all privileges on table public.teacher_publication_requests from anon, public, authenticated;
grant select on table public.teacher_publication_requests to authenticated;

drop policy if exists teacher_publication_requests_read_owner_admin
  on public.teacher_publication_requests;
create policy teacher_publication_requests_read_owner_admin
on public.teacher_publication_requests
for select to authenticated
using (
  owner_id = (select auth.uid())
  or public.gosvt_teacher_community_is_admin()
);

create table if not exists public.teacher_public_resources (
  id uuid primary key default gen_random_uuid(),
  source_resource_id uuid not null unique,
  title text not null check (char_length(trim(title)) between 2 and 180),
  description text not null default '' check (char_length(description) <= 3000),
  category text not null check (category in (
    'curriculum','lesson','worksheet','presentation','assessment',
    'exam','correction','planning','professional','training','other'
  )),
  school_level text,
  school_stream text,
  language text,
  school_year text,
  chapter text,
  theme text,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 52428800),
  public_object_path text not null unique,
  published_at timestamptz not null default now()
);

create index if not exists teacher_public_resources_category_idx
  on public.teacher_public_resources(category, published_at desc);
create index if not exists teacher_public_resources_level_idx
  on public.teacher_public_resources(school_level, school_stream, published_at desc);

alter table public.teacher_public_resources enable row level security;
revoke all privileges on table public.teacher_public_resources from public, anon, authenticated;
grant select on table public.teacher_public_resources to anon, authenticated;

drop policy if exists teacher_public_resources_read_published
  on public.teacher_public_resources;
create policy teacher_public_resources_read_published
on public.teacher_public_resources
for select to anon, authenticated
using (true);

-- Separate public bucket. The private teacher-community bucket is not modified.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'teacher-public-library',
  'teacher-public-library',
  true,
  52428800,
  array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.oasis.opendocument.text',
    'application/vnd.oasis.opendocument.presentation',
    'image/jpeg','image/png','image/webp','text/plain','application/zip'
  ]
)
on conflict (id) do update set
  public = true,
  file_size_limit = 52428800,
  allowed_mime_types = excluded.allowed_mime_types;

-- Public resources are read through the public bucket URL. Do not grant
-- anonymous write, update, or delete access to its objects.
drop policy if exists teacher_public_library_no_anon_mutations on storage.objects;
create policy teacher_public_library_service_managed
on storage.objects
for all to service_role
using (bucket_id = 'teacher-public-library')
with check (bucket_id = 'teacher-public-library');
