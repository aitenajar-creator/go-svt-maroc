-- Private two-way messaging between delegated platform managers and school-community recipients.
-- Each recipient gets an isolated thread; no recipient can discover another recipient's thread.
create table if not exists public.platform_contact_threads (
  id uuid primary key default gen_random_uuid(),
  manager_id uuid not null references auth.users(id) on delete restrict,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  recipient_roles text[] not null,
  subject_ar text not null check (char_length(btrim(subject_ar)) between 3 and 180),
  subject_fr text not null check (char_length(btrim(subject_fr)) between 3 and 180),
  subject_en text not null check (char_length(btrim(subject_en)) between 3 and 180),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (manager_id, recipient_id),
  constraint platform_contact_thread_roles_valid check (
    cardinality(recipient_roles) > 0
    and recipient_roles <@ array[
      'student','teacher','guardian','school_owner','school_admin',
      'academic_director','coordinator','finance_manager'
    ]::text[]
    and array_position(recipient_roles,null) is null
  )
);
create index if not exists platform_contact_threads_manager_idx
  on public.platform_contact_threads(manager_id,updated_at desc);
create index if not exists platform_contact_threads_recipient_idx
  on public.platform_contact_threads(recipient_id,updated_at desc);

create table if not exists public.platform_contact_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.platform_contact_threads(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body_ar text not null check (char_length(btrim(body_ar)) between 1 and 5000),
  body_fr text not null check (char_length(btrim(body_fr)) between 1 and 5000),
  body_en text not null check (char_length(btrim(body_en)) between 1 and 5000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists platform_contact_messages_thread_idx
  on public.platform_contact_messages(thread_id,created_at desc);

alter table public.platform_contact_threads enable row level security;
alter table public.platform_contact_messages enable row level security;
revoke all on public.platform_contact_threads from public,anon,authenticated;
revoke all on public.platform_contact_messages from public,anon,authenticated;
revoke all on public.platform_contact_threads from anon, authenticated;
revoke all on public.platform_contact_messages from anon, authenticated;

create or replace function public.gosvt_platform_contact_send_to_roles(
  p_subject_ar text,p_subject_fr text,p_subject_en text,
  p_body_ar text,p_body_fr text,p_body_en text,
  p_audience_roles text[],p_reason text
)
returns table(recipient_count integer,threads_updated integer)
language plpgsql volatile security definer
set search_path = pg_catalog,public,gosvt_governance_private
as $$
declare
  v_user uuid := (select auth.uid());
  v_roles text[] := coalesce(p_audience_roles,'{}'::text[]);
  v_allowed text[] := array[
    'student','teacher','guardian','school_owner','school_admin',
    'academic_director','coordinator','finance_manager'
  ]::text[];
  v_recipients integer := 0;
  v_threads integer := 0;
begin
  if v_user is null or not gosvt_governance_private.platform_has_permission('communications.send') then
    raise exception 'platform_contact_not_authorized' using errcode='42501';
  end if;
  if p_subject_ar is null or char_length(btrim(p_subject_ar)) not between 3 and 180
     or p_subject_fr is null or char_length(btrim(p_subject_fr)) not between 3 and 180
     or p_subject_en is null or char_length(btrim(p_subject_en)) not between 3 and 180
     or p_body_ar is null or char_length(btrim(p_body_ar)) not between 1 and 5000
     or p_body_fr is null or char_length(btrim(p_body_fr)) not between 1 and 5000
     or p_body_en is null or char_length(btrim(p_body_en)) not between 1 and 5000 then
    raise exception 'platform_contact_content_invalid' using errcode='22023';
  end if;
  if cardinality(v_roles)=0 or not (v_roles <@ v_allowed)
     or array_position(v_roles,null) is not null
     or cardinality(v_roles)<>cardinality(array(select distinct unnest(v_roles))) then
    raise exception 'platform_contact_audience_invalid' using errcode='22023';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) not between 20 and 1000 then
    raise exception 'administrative_reason_required' using errcode='22023';
  end if;

  -- Enforce the audience ceiling before creating or updating any thread/message rows.
  -- Count distinct people across active memberships so multi-school members count once.
  select count(*)::integer into v_recipients
  from (
    select sm.user_id
    from public.school_memberships sm
    join public.virtual_schools vs on vs.id=sm.school_id and vs.status='active'
    where sm.status='active' and sm.role=any(v_roles) and sm.user_id<>v_user
    group by sm.user_id
  ) eligible_recipients;

  if v_recipients=0 then
    raise exception 'platform_contact_no_recipients' using errcode='22023';
  end if;
  if v_recipients>5000 then
    raise exception 'platform_contact_audience_too_large' using errcode='22023';
  end if;

  with recipients as (
    select sm.user_id,
           array_agg(distinct sm.role order by sm.role) as roles
    from public.school_memberships sm
    join public.virtual_schools vs on vs.id=sm.school_id and vs.status='active'
    where sm.status='active' and sm.role=any(v_roles) and sm.user_id<>v_user
    group by sm.user_id
  ), threads as (
    insert into public.platform_contact_threads(
      manager_id,recipient_id,recipient_roles,subject_ar,subject_fr,subject_en
    )
    select v_user,r.user_id,r.roles,btrim(p_subject_ar),btrim(p_subject_fr),btrim(p_subject_en)
    from recipients r
    on conflict(manager_id,recipient_id) do update
      set recipient_roles=excluded.recipient_roles,
          subject_ar=excluded.subject_ar,
          subject_fr=excluded.subject_fr,
          subject_en=excluded.subject_en,
          updated_at=now()
    returning id,recipient_id
  ), messages as (
    insert into public.platform_contact_messages(
      thread_id,sender_id,body_ar,body_fr,body_en
    )
    select t.id,v_user,btrim(p_body_ar),btrim(p_body_fr),btrim(p_body_en)
    from threads t
    returning id
  )
  select (select count(*) from threads)::integer,(select count(*) from messages)::integer
    into v_recipients,v_threads;

  perform gosvt_governance_private.platform_audit_append(
    'platform.contact_campaign_sent','platform_contact_campaign',null,btrim(p_reason),
    jsonb_build_object('audience_roles',v_roles,'recipient_count',v_recipients,'languages',array['ar','fr','en'])
  );
  return query select v_recipients,v_threads;
end;
$$;
revoke all on function public.gosvt_platform_contact_send_to_roles(text,text,text,text,text,text,text[],text) from public,anon;
grant execute on function public.gosvt_platform_contact_send_to_roles(text,text,text,text,text,text,text[],text) to authenticated;

create or replace function public.gosvt_platform_contact_list_threads(p_limit integer default 30,p_offset integer default 0)
returns table(
 thread_id uuid,counterpart_id uuid,counterpart_name text,counterpart_role text,
 subject_ar text,subject_fr text,subject_en text,
 last_body_ar text,last_body_fr text,last_body_en text,
 last_sender_id uuid,unread_count bigint,updated_at timestamptz,total_count bigint
)
language plpgsql stable security definer
set search_path=pg_catalog,public,gosvt_governance_private
as $$
declare v_user uuid:=(select auth.uid()); v_limit integer:=least(greatest(coalesce(p_limit,30),1),50); v_offset integer:=greatest(coalesce(p_offset,0),0);
begin
 if v_user is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if not gosvt_governance_private.platform_has_permission('communications.send')
    and not exists(select 1 from public.platform_contact_threads t where t.recipient_id=v_user) then
   return;
 end if;
 return query
 select t.id,case when t.manager_id=v_user then t.recipient_id else t.manager_id end,
        coalesce(p.display_name,'عضو المنصة'),
        case when t.manager_id=v_user then array_to_string(t.recipient_roles,',') else 'platform_manager' end,
        t.subject_ar,t.subject_fr,t.subject_en,
        m.body_ar,m.body_fr,m.body_en,m.sender_id,
        (select count(*) from public.platform_contact_messages unread
          where unread.thread_id=t.id and unread.sender_id<>v_user and unread.read_at is null),
        t.updated_at,count(*) over()::bigint
 from public.platform_contact_threads t
 left join public.profiles p on p.id=case when t.manager_id=v_user then t.recipient_id else t.manager_id end
 left join lateral (
   select msg.body_ar,msg.body_fr,msg.body_en,msg.sender_id
   from public.platform_contact_messages msg
   where msg.thread_id=t.id order by msg.created_at desc,msg.id desc limit 1
 ) m on true
 where (t.manager_id=v_user and gosvt_governance_private.platform_has_permission('communications.send'))
    or t.recipient_id=v_user
 order by t.updated_at desc,t.id desc
 limit v_limit offset v_offset;
end;
$$;
revoke all on function public.gosvt_platform_contact_list_threads(integer,integer) from public,anon;
grant execute on function public.gosvt_platform_contact_list_threads(integer,integer) to authenticated;

create or replace function public.gosvt_platform_contact_list_messages(p_thread_id uuid,p_limit integer default 100)
returns table(message_id uuid,sender_id uuid,body_ar text,body_fr text,body_en text,created_at timestamptz,read_at timestamptz)
language plpgsql stable security definer
set search_path=pg_catalog,public,gosvt_governance_private
as $$
declare v_user uuid:=(select auth.uid()); v_limit integer:=least(greatest(coalesce(p_limit,100),1),200);
begin
 if v_user is null or not exists(
   select 1 from public.platform_contact_threads t
   where t.id=p_thread_id and (
     t.recipient_id=v_user or (
       t.manager_id=v_user and gosvt_governance_private.platform_has_permission('communications.send')
     )
   )
 ) then raise exception 'platform_contact_thread_not_found_or_forbidden' using errcode='42501'; end if;
 return query select m.id,m.sender_id,m.body_ar,m.body_fr,m.body_en,m.created_at,m.read_at
 from public.platform_contact_messages m where m.thread_id=p_thread_id
 order by m.created_at desc,m.id desc limit v_limit;
end;
$$;
revoke all on function public.gosvt_platform_contact_list_messages(uuid,integer) from public,anon;
grant execute on function public.gosvt_platform_contact_list_messages(uuid,integer) to authenticated;

create or replace function public.gosvt_platform_contact_mark_read(p_thread_id uuid)
returns integer
language plpgsql volatile security definer
set search_path=pg_catalog,public,gosvt_governance_private
as $$
declare v_user uuid:=(select auth.uid()); v_count integer;
begin
 if v_user is null or not exists(
   select 1 from public.platform_contact_threads t
   where t.id=p_thread_id and (
     t.recipient_id=v_user or (
       t.manager_id=v_user and gosvt_governance_private.platform_has_permission('communications.send')
     )
   )
 ) then raise exception 'platform_contact_thread_not_found_or_forbidden' using errcode='42501'; end if;
 update public.platform_contact_messages m set read_at=now()
 where m.thread_id=p_thread_id and m.sender_id<>v_user and m.read_at is null;
 get diagnostics v_count=row_count;
 return v_count;
end;
$$;
revoke all on function public.gosvt_platform_contact_mark_read(uuid) from public,anon;
grant execute on function public.gosvt_platform_contact_mark_read(uuid) to authenticated;

create or replace function public.gosvt_platform_contact_reply(
 p_thread_id uuid,p_body_ar text,p_body_fr text,p_body_en text
)
returns uuid
language plpgsql volatile security definer
set search_path=pg_catalog,public,gosvt_governance_private
as $$
declare v_user uuid:=(select auth.uid()); v_message uuid;
begin
 if v_user is null or not exists(
   select 1 from public.platform_contact_threads t
   where t.id=p_thread_id and (
     t.recipient_id=v_user or (
       t.manager_id=v_user and gosvt_governance_private.platform_has_permission('communications.send')
     )
   )
 ) then raise exception 'platform_contact_thread_not_found_or_forbidden' using errcode='42501'; end if;
 if p_body_ar is null or char_length(btrim(p_body_ar)) not between 1 and 5000
    or p_body_fr is null or char_length(btrim(p_body_fr)) not between 1 and 5000
    or p_body_en is null or char_length(btrim(p_body_en)) not between 1 and 5000 then
   raise exception 'platform_contact_content_invalid' using errcode='22023';
 end if;
 insert into public.platform_contact_messages(thread_id,sender_id,body_ar,body_fr,body_en)
 values(p_thread_id,v_user,btrim(p_body_ar),btrim(p_body_fr),btrim(p_body_en))
 returning id into v_message;
 update public.platform_contact_threads set updated_at=now() where id=p_thread_id;
 return v_message;
end;
$$;
revoke all on function public.gosvt_platform_contact_reply(uuid,text,text,text) from public,anon;
grant execute on function public.gosvt_platform_contact_reply(uuid,text,text,text) to authenticated;

comment on table public.platform_contact_threads is
 'Private one-to-one platform manager contact threads. Recipients cannot discover other recipients or campaigns.';
comment on table public.platform_contact_messages is
 'Private multilingual messages exchanged only between the thread manager and its single recipient.';
