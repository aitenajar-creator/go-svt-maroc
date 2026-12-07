-- Paid tutoring foundation for the primary GO SVT Maroc project only.
-- Uses existing profiles roles; does not alter student accounts or existing free learning tables.
do $preflight$
begin
  if to_regclass('public.profiles') is null then
    raise exception 'Primary GO SVT Maroc profiles table is required';
  end if;
  if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='profiles' and column_name='role') then
    raise exception 'Expected profiles.role column';
  end if;
end
$preflight$;

create or replace function public.gosvt_tutoring_is_admin()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select auth.uid() is not null
     and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
$$;
revoke all on function public.gosvt_tutoring_is_admin() from public, anon;
grant execute on function public.gosvt_tutoring_is_admin() to authenticated;

create table if not exists public.tutoring_subjects (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 100),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 100),
  description text not null default '' check (char_length(description) <= 1000),
  is_active boolean not null default true,
  sort_order integer not null default 0 check (sort_order between 0 and 9999),
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);


insert into public.tutoring_subjects(name,slug,description,sort_order) values
 ('علوم الحياة والأرض','svt','علوم الحياة والأرض',10),
 ('الرياضيات','mathematics','الرياضيات',20),
 ('الفيزياء والكيمياء','physics-chemistry','الفيزياء والكيمياء',30),
 ('اللغة العربية','arabic','اللغة العربية',40),
 ('اللغة الفرنسية','french','اللغة الفرنسية',50),
 ('اللغة الإنجليزية','english','اللغة الإنجليزية',60),
 ('الفلسفة','philosophy','الفلسفة',70),
 ('الاجتماعيات','social-studies','التاريخ والجغرافيا',80),
 ('التربية الإسلامية','islamic-education','التربية الإسلامية',90),
 ('المعلوميات','computer-science','المعلوميات',100),
 ('علوم المهندس','engineering-sciences','علوم المهندس',110),
 ('الاقتصاد والتدبير','economics-management','الاقتصاد والتدبير',120),
 ('المحاسبة','accounting','المحاسبة',130),
 ('مواد أخرى','other','مواد دراسية أخرى',999)
on conflict (slug) do nothing;

create table if not exists public.tutoring_courses (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.tutoring_subjects(id) on delete restrict,
  teacher_id uuid not null references public.profiles(id) on delete restrict,
  teacher_label text not null check (char_length(trim(teacher_label)) between 2 and 120),
  title text not null check (char_length(trim(title)) between 3 and 180),
  description text not null default '' check (char_length(description) <= 3000),
  study_level text not null check (char_length(trim(study_level)) between 1 and 40),
  study_track text check (study_track is null or char_length(trim(study_track)) between 1 and 50),
  delivery_mode text not null check (delivery_mode in ('group','individual','intensive')),
  starts_at timestamptz,
  ends_at timestamptz,
  enrollment_deadline timestamptz,
  session_count integer not null default 1 check (session_count between 1 and 200),
  session_duration_minutes integer not null default 60 check (session_duration_minutes between 15 and 240),
  capacity integer not null default 1 check (capacity between 1 and 500),
  price_amount numeric(10,2) not null check (price_amount > 0),
  currency text not null default 'MAD' check (currency = 'MAD'),
  status text not null default 'draft' check (status in ('draft','published','archived')),
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    study_track is null
    or (study_level = 'TC' and study_track in ('TCS','TCL'))
    or (study_level = '1BAC' and study_track in ('1BACSE','1BACSM','1BACL'))
    or (study_level = '2BAC' and study_track in ('2BACSVT','2BACSP','2BACSM'))
  ),
  check (ends_at is null or starts_at is null or ends_at > starts_at),
  check (enrollment_deadline is null or starts_at is null or enrollment_deadline <= starts_at)
);

create table if not exists public.tutoring_compensation_rules (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  course_id uuid references public.tutoring_courses(id) on delete cascade,
  compensation_type text not null check (compensation_type in ('per_session','percentage','fixed_course','monthly','custom')),
  amount numeric(10,2),
  percentage numeric(5,2),
  notes text not null default '' check (char_length(notes) <= 1500),
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (compensation_type = 'percentage' and percentage is not null and percentage > 0 and percentage <= 100 and amount is null)
    or (compensation_type in ('per_session','fixed_course','monthly') and amount is not null and amount > 0 and percentage is null)
    or (compensation_type = 'custom' and char_length(trim(notes)) >= 5)
  )
);
create unique index if not exists tutoring_compensation_teacher_default_uq
  on public.tutoring_compensation_rules(teacher_id)
  where course_id is null and is_active;
create unique index if not exists tutoring_compensation_course_uq
  on public.tutoring_compensation_rules(course_id)
  where course_id is not null and is_active;
create index if not exists tutoring_courses_catalog_idx
  on public.tutoring_courses(status, study_level, study_track, starts_at);
create index if not exists tutoring_courses_teacher_idx
  on public.tutoring_courses(teacher_id, status, starts_at);

create table if not exists public.tutoring_enrollments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.tutoring_courses(id) on delete restrict,
  student_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending_review'
    check (status in ('pending_review','awaiting_payment','active','rejected','cancelled','completed')),
  student_message text not null default '' check (char_length(student_message) <= 1500),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  activated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists tutoring_enrollment_one_open_request
  on public.tutoring_enrollments(course_id, student_id)
  where status in ('pending_review','awaiting_payment','active');
create index if not exists tutoring_enrollments_student_idx
  on public.tutoring_enrollments(student_id, created_at desc);
create index if not exists tutoring_enrollments_course_idx
  on public.tutoring_enrollments(course_id, status);

create table if not exists public.tutoring_payments (
  id uuid primary key default gen_random_uuid(),
  enrollment_id uuid not null references public.tutoring_enrollments(id) on delete restrict,
  student_id uuid not null references public.profiles(id) on delete cascade,
  payment_method text not null check (payment_method in ('manual','online')),
  amount numeric(10,2) not null check (amount > 0),
  currency text not null default 'MAD' check (currency = 'MAD'),
  status text not null default 'pending_review'
    check (status in ('initiated','pending_review','paid','rejected','refunded')),
  payment_reference text check (payment_reference is null or char_length(payment_reference) <= 180),
  proof_path text check (proof_path is null or char_length(proof_path) <= 500),
  provider_reference text check (provider_reference is null or char_length(provider_reference) <= 220),
  verified_by uuid references public.profiles(id) on delete set null,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists tutoring_payments_student_idx
  on public.tutoring_payments(student_id, created_at desc);
create index if not exists tutoring_payments_review_idx
  on public.tutoring_payments(status, created_at);
create unique index if not exists tutoring_payment_one_open_per_enrollment
  on public.tutoring_payments(enrollment_id)
  where status in ('initiated','pending_review','paid');

alter table public.tutoring_subjects enable row level security;
alter table public.tutoring_courses enable row level security;
alter table public.tutoring_compensation_rules enable row level security;
alter table public.tutoring_enrollments enable row level security;
alter table public.tutoring_payments enable row level security;

revoke all on public.tutoring_subjects, public.tutoring_courses,
  public.tutoring_compensation_rules, public.tutoring_enrollments,
  public.tutoring_payments from public, anon, authenticated;

grant select, insert, update on public.tutoring_subjects to authenticated;
grant select, insert, update on public.tutoring_courses to authenticated;
grant select, insert, update on public.tutoring_compensation_rules to authenticated;
grant select, update on public.tutoring_enrollments to authenticated;
grant insert(course_id, student_id, status, student_message) on public.tutoring_enrollments to authenticated;
grant select, update on public.tutoring_payments to authenticated;
grant insert(enrollment_id, student_id, payment_method, amount, currency, status, payment_reference, proof_path) on public.tutoring_payments to authenticated;
grant all on public.tutoring_subjects, public.tutoring_courses,
  public.tutoring_compensation_rules, public.tutoring_enrollments,
  public.tutoring_payments to service_role;

create policy tutoring_subjects_read on public.tutoring_subjects
for select to authenticated
using (is_active or (select public.gosvt_tutoring_is_admin()));
create policy tutoring_subjects_admin_write on public.tutoring_subjects
for all to authenticated
using ((select public.gosvt_tutoring_is_admin()))
with check ((select public.gosvt_tutoring_is_admin()));

create policy tutoring_courses_catalog_read on public.tutoring_courses
for select to authenticated
using (
  status = 'published'
  or teacher_id = (select auth.uid())
  or (select public.gosvt_tutoring_is_admin())
);
create policy tutoring_courses_admin_write on public.tutoring_courses
for all to authenticated
using ((select public.gosvt_tutoring_is_admin()))
with check (
  (select public.gosvt_tutoring_is_admin())
  and exists (select 1 from public.profiles p where p.id = teacher_id and p.role = 'teacher')
);

create policy tutoring_compensation_read on public.tutoring_compensation_rules
for select to authenticated
using (teacher_id = (select auth.uid()) or (select public.gosvt_tutoring_is_admin()));
create policy tutoring_compensation_admin_write on public.tutoring_compensation_rules
for all to authenticated
using ((select public.gosvt_tutoring_is_admin()))
with check (
  (select public.gosvt_tutoring_is_admin())
  and exists (select 1 from public.profiles p where p.id = teacher_id and p.role = 'teacher')
  and (course_id is null or exists (
    select 1 from public.tutoring_courses c
    where c.id = course_id and c.teacher_id = tutoring_compensation_rules.teacher_id
  ))
);

create policy tutoring_enrollments_read_related on public.tutoring_enrollments
for select to authenticated
using (
  student_id = (select auth.uid())
  or (select public.gosvt_tutoring_is_admin())
  or exists (
    select 1 from public.tutoring_courses c
    where c.id = course_id and c.teacher_id = (select auth.uid())
  )
);
create policy tutoring_enrollments_student_request on public.tutoring_enrollments
for insert to authenticated
with check (
  student_id = (select auth.uid())
  and status = 'pending_review'
  and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'student')
  and exists (
    select 1 from public.tutoring_courses c
    join public.student_academic_profiles ap on ap.student_id = (select auth.uid())
    where c.id = course_id and c.status = 'published'
      and c.study_level = ap.study_level
      and (c.study_track is null or c.study_track = ap.study_track)
  )
);
create policy tutoring_enrollments_admin_update on public.tutoring_enrollments
for update to authenticated
using ((select public.gosvt_tutoring_is_admin()))
with check ((select public.gosvt_tutoring_is_admin()));

create policy tutoring_payments_read_related on public.tutoring_payments
for select to authenticated
using (student_id = (select auth.uid()) or (select public.gosvt_tutoring_is_admin()));
create policy tutoring_payments_manual_submission on public.tutoring_payments
for insert to authenticated
with check (
  student_id = (select auth.uid())
  and payment_method = 'manual'
  and status = 'pending_review'
  and exists (
    select 1
    from public.tutoring_enrollments e
    join public.tutoring_courses c on c.id = e.course_id
    where e.id = enrollment_id
      and e.student_id = (select auth.uid())
      and e.status = 'awaiting_payment'
      and c.price_amount = amount
      and c.currency = tutoring_payments.currency
  )
);
create policy tutoring_payments_admin_update on public.tutoring_payments
for update to authenticated
using ((select public.gosvt_tutoring_is_admin()))
with check ((select public.gosvt_tutoring_is_admin()));

create or replace function public.gosvt_tutoring_activate_enrollment()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if new.status = 'paid' and old.status is distinct from 'paid' then
    update public.tutoring_enrollments
       set status = 'active', activated_at = now(), updated_at = now()
     where id = new.enrollment_id and student_id = new.student_id and status = 'awaiting_payment';
    if not found then
      raise exception 'enrollment_not_awaiting_payment';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.gosvt_tutoring_activate_enrollment() from public, anon, authenticated;
drop trigger if exists tutoring_payment_activate_enrollment on public.tutoring_payments;
create trigger tutoring_payment_activate_enrollment
after update of status on public.tutoring_payments
for each row execute function public.gosvt_tutoring_activate_enrollment();

comment on table public.tutoring_subjects is 'Admin-managed subject catalog for paid tutoring across all school subjects.';
comment on table public.tutoring_courses is 'Published and draft tutoring offers, managed by platform administrators.';
comment on table public.tutoring_compensation_rules is 'Manager-defined teacher compensation; course-specific active rule overrides teacher default.';
comment on table public.tutoring_enrollments is 'Student requests require manager review before payment is accepted.';
comment on table public.tutoring_payments is 'Manual proof submissions are student-created; online payment confirmation is server-side only.';

-- Private manual-payment proof storage. Students can upload only into their own
-- enrollment folder while that enrollment is awaiting payment.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tutoring-payment-proofs','tutoring-payment-proofs',false,5242880,array['image/jpeg','image/png','application/pdf'])
on conflict (id) do update set public=false, file_size_limit=5242880,
  allowed_mime_types=array['image/jpeg','image/png','application/pdf'];

drop policy if exists tutoring_payment_proof_upload on storage.objects;
create policy tutoring_payment_proof_upload on storage.objects
for insert to authenticated
with check (
  bucket_id='tutoring-payment-proofs'
  and (storage.foldername(name))[1]=(select auth.uid())::text
  and (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and exists (
    select 1 from public.tutoring_enrollments e
    where e.id=((storage.foldername(name))[2])::uuid
      and e.student_id=(select auth.uid())
      and e.status='awaiting_payment'
  )
);
drop policy if exists tutoring_payment_proof_read on storage.objects;
create policy tutoring_payment_proof_read on storage.objects
for select to authenticated
using (
  bucket_id='tutoring-payment-proofs'
  and (
    (storage.foldername(name))[1]=(select auth.uid())::text
    or (select public.gosvt_tutoring_is_admin())
  )
);

-- Enforce seat limits atomically at approval time, not only in the browser UI.
create or replace function public.gosvt_tutoring_check_capacity()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_capacity integer;
  v_reserved bigint;
begin
  if new.status = 'awaiting_payment' and old.status is distinct from 'awaiting_payment' then
    select capacity into v_capacity
      from public.tutoring_courses
     where id = new.course_id
     for update;
    select count(*) into v_reserved
      from public.tutoring_enrollments
     where course_id = new.course_id
       and status in ('awaiting_payment','active')
       and id <> new.id;
    if v_reserved >= v_capacity then
      raise exception 'tutoring_course_capacity_reached';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.gosvt_tutoring_check_capacity() from public, anon, authenticated;
drop trigger if exists tutoring_enrollment_capacity_guard on public.tutoring_enrollments;
create trigger tutoring_enrollment_capacity_guard
before update of status on public.tutoring_enrollments
for each row execute function public.gosvt_tutoring_check_capacity();
