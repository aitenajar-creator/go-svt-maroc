-- School finance ledger: append-only entries with audited voiding and RPC-only access.
create table if not exists public.school_financial_entries (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.virtual_schools(id) on delete restrict,
  entry_type text not null check (entry_type in ('income','expense')),
  category text not null check (char_length(btrim(category)) between 2 and 60),
  amount numeric(14,2) not null check (amount > 0 and amount <= 999999999999.99),
  currency text not null default 'MAD' check (currency='MAD'),
  payment_method text not null check (payment_method in ('cash','bank_transfer','card','cheque','other')),
  reference text check (reference is null or char_length(reference)<=100),
  description text not null default '' check (char_length(description)<=500),
  entry_date date not null,
  status text not null default 'recorded' check (status in ('recorded','voided')),
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  voided_by uuid references public.profiles(id) on delete restrict,
  voided_at timestamptz,
  void_reason text,
  check ((status='voided')=(voided_at is not null)),
  check ((status='voided')=(voided_by is not null)),
  check ((status='voided')=(void_reason is not null))
);
create index if not exists school_financial_entries_school_date_idx
  on public.school_financial_entries(school_id,entry_date desc,created_at desc);
create index if not exists school_financial_entries_school_type_date_idx
  on public.school_financial_entries(school_id,entry_type,entry_date desc)
  where status='recorded';

create table if not exists public.school_financial_audit_events (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.virtual_schools(id) on delete restrict,
  entry_id uuid not null references public.school_financial_entries(id) on delete restrict,
  actor_user_id uuid not null references public.profiles(id) on delete restrict,
  action text not null check (action in ('created','voided')),
  reason text,
  snapshot jsonb not null,
  created_at timestamptz not null default now(),
  check ((action='voided')=(reason is not null))
);
create index if not exists school_financial_audit_school_created_idx
  on public.school_financial_audit_events(school_id,created_at desc);

alter table public.school_financial_entries enable row level security;
alter table public.school_financial_audit_events enable row level security;
revoke all on public.school_financial_entries,public.school_financial_audit_events from public,anon,authenticated;
grant all on public.school_financial_entries,public.school_financial_audit_events to service_role;
-- Explicit client-role revokes are kept separate for the repository RLS audit guard.
revoke all on public.school_financial_entries from anon, authenticated;
revoke all on public.school_financial_audit_events from anon, authenticated;

create or replace function private.gosvt_prevent_school_financial_audit_mutation()
returns trigger language plpgsql set search_path=''
as $$
begin
  raise exception 'school_financial_audit_is_append_only' using errcode='42501';
end;
$$;
revoke all on function private.gosvt_prevent_school_financial_audit_mutation() from public,anon,authenticated,service_role;
drop trigger if exists school_financial_audit_no_mutation on public.school_financial_audit_events;
create trigger school_financial_audit_no_mutation
before update or delete on public.school_financial_audit_events
for each row execute function private.gosvt_prevent_school_financial_audit_mutation();

create or replace function public.gosvt_school_finance_summary(
  p_school_id uuid,p_from date default null,p_to date default null
) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare v_actor uuid:=auth.uid(); v_income numeric(14,2); v_expense numeric(14,2); v_count integer;
begin
  if v_actor is null then raise exception 'authentication_required' using errcode='42501'; end if;
  if p_school_id is null or (p_from is not null and p_to is not null and p_from>p_to) then
    raise exception 'invalid_finance_filter' using errcode='22023';
  end if;
  if not exists (
    select 1 from public.school_memberships sm join public.virtual_schools vs on vs.id=sm.school_id
    where sm.school_id=p_school_id and sm.user_id=v_actor and sm.status='active'
      and vs.status='active' and sm.role in ('school_owner','school_admin','finance_manager')
  ) then raise exception 'school_finance_not_authorized' using errcode='42501'; end if;
  select coalesce(sum(amount) filter(where entry_type='income'),0),
         coalesce(sum(amount) filter(where entry_type='expense'),0),count(*)::integer
    into v_income,v_expense,v_count
  from public.school_financial_entries
  where school_id=p_school_id and status='recorded'
    and (p_from is null or entry_date>=p_from) and (p_to is null or entry_date<=p_to);
  return jsonb_build_object('income',v_income,'expenses',v_expense,'balance',v_income-v_expense,'entries_count',v_count,'currency','MAD');
end;
$$;
revoke all on function public.gosvt_school_finance_summary(uuid,date,date) from public,anon;
grant execute on function public.gosvt_school_finance_summary(uuid,date,date) to authenticated;

create or replace function public.gosvt_school_finance_list_entries(
  p_school_id uuid,p_from date default null,p_to date default null,
  p_type text default null,p_limit integer default 50,p_offset integer default 0
) returns table(
  id uuid,entry_type text,category text,amount numeric,currency text,payment_method text,
  reference text,description text,entry_date date,status text,created_at timestamptz
)
language plpgsql security definer set search_path=''
as $$
declare v_actor uuid:=auth.uid();
begin
  if v_actor is null then raise exception 'authentication_required' using errcode='42501'; end if;
  if p_school_id is null or (p_from is not null and p_to is not null and p_from>p_to)
     or (p_type is not null and p_type not in ('income','expense'))
     or p_limit is null or p_limit not between 1 and 100 or p_offset is null or p_offset<0 then
    raise exception 'invalid_finance_filter' using errcode='22023';
  end if;
  if not exists (
    select 1 from public.school_memberships sm join public.virtual_schools vs on vs.id=sm.school_id
    where sm.school_id=p_school_id and sm.user_id=v_actor and sm.status='active'
      and vs.status='active' and sm.role in ('school_owner','school_admin','finance_manager')
  ) then raise exception 'school_finance_not_authorized' using errcode='42501'; end if;
  return query select e.id,e.entry_type,e.category,e.amount,e.currency,e.payment_method,
    e.reference,e.description,e.entry_date,e.status,e.created_at
  from public.school_financial_entries e
  where e.school_id=p_school_id
    and (p_from is null or e.entry_date>=p_from) and (p_to is null or e.entry_date<=p_to)
    and (p_type is null or e.entry_type=p_type)
  order by e.entry_date desc,e.created_at desc,e.id desc
  limit p_limit offset p_offset;
end;
$$;
revoke all on function public.gosvt_school_finance_list_entries(uuid,date,date,text,integer,integer) from public,anon;
grant execute on function public.gosvt_school_finance_list_entries(uuid,date,date,text,integer,integer) to authenticated;

create or replace function public.gosvt_school_finance_create_entry(
  p_school_id uuid,p_type text,p_category text,p_amount numeric,
  p_payment_method text,p_entry_date date,p_description text default '',
  p_reference text default null
) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare v_actor uuid:=auth.uid(); v_role text; v_entry public.school_financial_entries%rowtype;
begin
  if v_actor is null then raise exception 'authentication_required' using errcode='42501'; end if;
  if p_school_id is null or p_type is null or p_type not in ('income','expense')
    or nullif(btrim(coalesce(p_category,'')),'') is null or char_length(btrim(p_category))>60
    or p_amount is null or p_amount<=0 or p_amount>999999999999.99
    or p_payment_method is null or p_payment_method not in ('cash','bank_transfer','card','cheque','other')
    or p_entry_date is null or char_length(coalesce(p_description,''))>500
    or char_length(coalesce(p_reference,''))>100 then
    raise exception 'invalid_financial_entry' using errcode='22023';
  end if;
  select sm.role into v_role
  from public.school_memberships sm join public.virtual_schools vs on vs.id=sm.school_id
  where sm.school_id=p_school_id and sm.user_id=v_actor and sm.status='active'
    and vs.status='active' and sm.role in ('school_owner','school_admin','finance_manager')
  for update of sm;
  if v_role is null then raise exception 'school_finance_not_authorized' using errcode='42501'; end if;
  insert into public.school_financial_entries(
    school_id,entry_type,category,amount,payment_method,entry_date,description,reference,created_by
  ) values (
    p_school_id,p_type,btrim(p_category),round(p_amount,2),p_payment_method,p_entry_date,
    btrim(coalesce(p_description,'')),nullif(btrim(coalesce(p_reference,'')),''),v_actor
  ) returning * into v_entry;
  insert into public.school_financial_audit_events(school_id,entry_id,actor_user_id,action,snapshot)
  values(p_school_id,v_entry.id,v_actor,'created',to_jsonb(v_entry));
  return jsonb_build_object('id',v_entry.id,'entry_type',v_entry.entry_type,'amount',v_entry.amount,'currency','MAD','status',v_entry.status);
end;
$$;
revoke all on function public.gosvt_school_finance_create_entry(uuid,text,text,numeric,text,date,text,text) from public,anon;
grant execute on function public.gosvt_school_finance_create_entry(uuid,text,text,numeric,text,date,text,text) to authenticated;

create or replace function public.gosvt_school_finance_void_entry(
  p_school_id uuid,p_entry_id uuid,p_reason text
) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare v_actor uuid:=auth.uid(); v_role text; v_entry public.school_financial_entries%rowtype;
begin
  if v_actor is null then raise exception 'authentication_required' using errcode='42501'; end if;
  if p_school_id is null or p_entry_id is null or char_length(btrim(coalesce(p_reason,''))) not between 8 and 500 then
    raise exception 'invalid_finance_void_reason' using errcode='22023';
  end if;
  select sm.role into v_role
  from public.school_memberships sm join public.virtual_schools vs on vs.id=sm.school_id
  where sm.school_id=p_school_id and sm.user_id=v_actor and sm.status='active'
    and vs.status='active' and sm.role in ('school_owner','school_admin')
  for update of sm;
  if v_role is null then raise exception 'school_finance_void_not_authorized' using errcode='42501'; end if;
  select * into v_entry from public.school_financial_entries
  where id=p_entry_id and school_id=p_school_id for update;
  if not found then raise exception 'financial_entry_not_found' using errcode='P0002'; end if;
  if v_entry.status<>'recorded' then raise exception 'financial_entry_already_voided' using errcode='22023'; end if;
  update public.school_financial_entries set status='voided',voided_by=v_actor,voided_at=now(),void_reason=btrim(p_reason)
  where id=p_entry_id returning * into v_entry;
  insert into public.school_financial_audit_events(school_id,entry_id,actor_user_id,action,reason,snapshot)
  values(p_school_id,v_entry.id,v_actor,'voided',btrim(p_reason),to_jsonb(v_entry));
  return jsonb_build_object('id',v_entry.id,'status',v_entry.status);
end;
$$;
revoke all on function public.gosvt_school_finance_void_entry(uuid,uuid,text) from public,anon;
grant execute on function public.gosvt_school_finance_void_entry(uuid,uuid,text) to authenticated;
