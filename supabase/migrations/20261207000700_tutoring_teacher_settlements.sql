-- Manager-controlled settlement statements for paid tutoring teachers.
create table if not exists public.tutoring_teacher_settlements (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles(id) on delete restrict,
  course_id uuid references public.tutoring_courses(id) on delete set null,
  period_start date not null,
  period_end date not null,
  amount_due numeric(10,2) not null check (amount_due > 0),
  amount_paid numeric(10,2) not null default 0 check (amount_paid >= 0 and amount_paid <= amount_due),
  currency text not null default 'MAD' check (currency = 'MAD'),
  status text not null default 'pending' check (status in ('pending','partially_paid','paid')),
  payment_method text check (payment_method is null or payment_method in ('cash','bank_transfer','mobile_wallet','other')),
  payment_reference text check (payment_reference is null or char_length(payment_reference) <= 180),
  paid_at timestamptz,
  notes text not null default '' check (char_length(notes) <= 1200),
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (period_end >= period_start),
  check (
    (status = 'pending' and amount_paid = 0)
    or (status = 'partially_paid' and amount_paid > 0 and amount_paid < amount_due)
    or (status = 'paid' and amount_paid = amount_due and paid_at is not null and payment_method is not null)
  ),
);
create index if not exists tutoring_settlements_teacher_period_idx
  on public.tutoring_teacher_settlements(teacher_id,period_start desc,created_at desc);
create index if not exists tutoring_settlements_status_idx
  on public.tutoring_teacher_settlements(status,created_at desc);

alter table public.tutoring_teacher_settlements enable row level security;
revoke all on public.tutoring_teacher_settlements from public,anon,authenticated;
grant select on public.tutoring_teacher_settlements to authenticated;
grant insert (teacher_id,course_id,period_start,period_end,amount_due,amount_paid,currency,status,payment_method,payment_reference,paid_at,notes,created_by)
  on public.tutoring_teacher_settlements to authenticated;
grant update (amount_due,amount_paid,status,payment_method,payment_reference,paid_at,notes,updated_at)
  on public.tutoring_teacher_settlements to authenticated;
grant all on public.tutoring_teacher_settlements to service_role;

create policy tutoring_settlements_read_related on public.tutoring_teacher_settlements
for select to authenticated
using (
  teacher_id = (select auth.uid())
  or (select public.gosvt_tutoring_is_admin())
);
create policy tutoring_settlements_admin_insert on public.tutoring_teacher_settlements
for insert to authenticated
with check (
  (select public.gosvt_tutoring_is_admin())
  and created_by = (select auth.uid())
  and exists (select 1 from public.profiles p where p.id = teacher_id and p.role = 'teacher')
  and (course_id is null or exists (
    select 1 from public.tutoring_courses c
    where c.id = course_id and c.teacher_id = tutoring_teacher_settlements.teacher_id
  ))
);
create policy tutoring_settlements_admin_update on public.tutoring_teacher_settlements
for update to authenticated
using ((select public.gosvt_tutoring_is_admin()))
with check (
  (select public.gosvt_tutoring_is_admin())
  and exists (select 1 from public.profiles p where p.id = teacher_id and p.role = 'teacher')
  and (course_id is null or exists (
    select 1 from public.tutoring_courses c
    where c.id = course_id and c.teacher_id = tutoring_teacher_settlements.teacher_id
  ))
);

comment on table public.tutoring_teacher_settlements is 'Manager-entered settlement statements for tutoring teachers; amounts are explicit snapshots based on the manager-defined compensation agreement and verified receipts.';
