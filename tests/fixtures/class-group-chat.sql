-- Minimal synthetic fixture for the class-group chat migration.
-- This fixture contains no production data and is used only by PGlite tests.
create schema auth;
create schema private;
create schema storage;
create role anon;
create role authenticated;

create table auth.users(id uuid primary key);
create function auth.uid() returns uuid
language sql stable
as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth, public, private, storage to authenticated;
grant execute on function auth.uid() to authenticated;

create table public.virtual_schools(id uuid primary key,status text not null default 'active');
create table public.school_classes(
  id uuid primary key,
  school_id uuid not null references public.virtual_schools(id),
  name text not null,
  status text not null default 'active',
  unique(id,school_id)
);
create table public.school_memberships(
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.virtual_schools(id),
  user_id uuid not null references auth.users(id),
  role text not null check (role in ('school_owner','school_admin','academic_director','finance_manager','coordinator','teacher','student','guardian')),
  status text not null default 'active' check (status in ('invited','active','suspended','left')),
  unique(school_id,user_id,role)
);
create table public.school_class_members(
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  class_id uuid not null,
  student_id uuid not null,
  membership_role text not null default 'student' check (membership_role='student'),
  status text not null default 'active',
  foreign key(class_id,school_id) references public.school_classes(id,school_id),
  foreign key(school_id,student_id,membership_role) references public.school_memberships(school_id,user_id,role)
);
create table public.school_teacher_assignments(
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  class_id uuid not null,
  teacher_id uuid not null,
  membership_role text not null default 'teacher' check (membership_role='teacher'),
  status text not null default 'active',
  foreign key(class_id,school_id) references public.school_classes(id,school_id),
  foreign key(school_id,teacher_id,membership_role) references public.school_memberships(school_id,user_id,role)
);

create table storage.objects(
  bucket_id text not null,
  name text not null,
  primary key(bucket_id,name)
);
create function storage.foldername(p_name text) returns text[]
language sql immutable
as $$
  select case
    when strpos(p_name,'/')=0 then array[]::text[]
    else string_to_array(regexp_replace(p_name,'/[^/]*$',''),'/')
  end
$$;
alter table storage.objects enable row level security;
grant select,insert,delete on storage.objects to authenticated;

insert into auth.users(id) values
 ('00000000-0000-0000-0000-000000000001'),
 ('00000000-0000-0000-0000-000000000002'),
 ('00000000-0000-0000-0000-000000000003'),
 ('00000000-0000-0000-0000-000000000004'),
 ('00000000-0000-0000-0000-000000000005'),
 ('00000000-0000-0000-0000-000000000006');

insert into public.virtual_schools(id)
values ('10000000-0000-0000-0000-000000000001');

insert into public.school_classes(id,school_id,name,status) values
 ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','2BAC SVT A','active'),
 ('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001','1BAC SM B','active'),
 ('20000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000001','2BAC PC C','active');

insert into public.school_memberships(school_id,user_id,role,status) values
 ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','student','active'),
 ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002','student','active'),
 ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000003','teacher','active'),
 ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000004','teacher','active'),
 ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000005','guardian','active'),
 ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000003','finance_manager','active'),
 ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000006','coordinator','active');

insert into public.school_class_members(school_id,class_id,student_id,status) values
 ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','active'),
 ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000002','active');

insert into public.school_teacher_assignments(school_id,class_id,teacher_id,status) values
 ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000003','active'),
 ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000004','active');
