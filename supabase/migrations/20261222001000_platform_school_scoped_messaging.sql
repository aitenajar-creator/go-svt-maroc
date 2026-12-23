-- Institution-scoped private messaging. Existing threads remain global (school_id IS NULL).
-- A manager/recipient pair can now have one global thread plus one thread per institution.
alter table public.platform_contact_threads
  add column if not exists school_id uuid references public.virtual_schools(id) on delete restrict;

alter table public.platform_contact_threads
  drop constraint if exists platform_contact_threads_manager_id_recipient_id_key;

create unique index if not exists platform_contact_threads_global_unique
  on public.platform_contact_threads(manager_id, recipient_id)
  where school_id is null;

create unique index if not exists platform_contact_threads_school_unique
  on public.platform_contact_threads(manager_id, recipient_id, school_id)
  where school_id is not null;

create index if not exists platform_contact_threads_school_manager_idx
  on public.platform_contact_threads(school_id, manager_id, updated_at desc)
  where school_id is not null;

comment on column public.platform_contact_threads.school_id is
  'NULL identifies legacy/platform-wide contact; a non-NULL value isolates the thread to one institution.';

-- Preserve the existing global campaign RPC while targeting only the global-thread index.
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
    select sm.user_id,array_agg(distinct sm.role order by sm.role) as roles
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
    on conflict(manager_id,recipient_id) where school_id is null do update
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
    jsonb_build_object('scope','platform','audience_roles',v_roles,'recipient_count',v_recipients,'languages',array['ar','fr','en'])
  );
  return query select v_recipients,v_threads;
end;
$$;
revoke all on function public.gosvt_platform_contact_send_to_roles(text,text,text,text,text,text,text[],text) from public,anon;
grant execute on function public.gosvt_platform_contact_send_to_roles(text,text,text,text,text,text,text[],text) to authenticated;

-- The manager sees only active institutions and only when already authorized to send messages.
create or replace function public.gosvt_platform_contact_list_active_schools(
  p_search text default null,p_limit integer default 100,p_offset integer default 0
)
returns table(school_id uuid,school_name text,school_slug text,total_count bigint)
language plpgsql volatile security definer
set search_path=pg_catalog,public,gosvt_governance_private
as $$
declare
  v_search text:=nullif(btrim(p_search),'');
  v_limit integer:=least(greatest(coalesce(p_limit,100),1),100);
  v_offset integer:=greatest(coalesce(p_offset,0),0);
begin
  if (select auth.uid()) is null
     or not gosvt_governance_private.platform_has_permission('communications.send') then
    raise exception 'platform_contact_not_authorized' using errcode='42501';
  end if;
  if v_offset>100000 then
    raise exception 'platform_contact_school_offset_invalid' using errcode='22023';
  end if;
  perform gosvt_governance_private.platform_audit_append(
    'platform.contact_school_directory_viewed','platform','active_school_directory',
    'Authorized institution selection for private messaging',
    jsonb_build_object('search_used',v_search is not null,'limit',v_limit,'offset',v_offset)
  );
  return query
    select s.id,s.name,s.slug,count(*) over()::bigint
    from public.virtual_schools s
    where s.status='active'
      and (v_search is null or position(lower(v_search) in lower(s.name))>0
           or position(lower(v_search) in lower(s.slug))>0)
    order by s.name,s.id
    limit v_limit offset v_offset;
end;
$$;
revoke all on function public.gosvt_platform_contact_list_active_schools(text,integer,integer) from public,anon;
grant execute on function public.gosvt_platform_contact_list_active_schools(text,integer,integer) to authenticated;

-- School-scoped campaign: membership and active-school checks are server-side;
-- audience size is preflighted before any thread, message or notification write.
create or replace function public.gosvt_platform_contact_send_to_school(
  p_school_id uuid,
  p_subject_ar text,p_subject_fr text,p_subject_en text,
  p_body_ar text,p_body_fr text,p_body_en text,
  p_audience_roles text[],p_reason text
)
returns table(recipient_count integer,threads_updated integer,school_name text)
language plpgsql volatile security definer
set search_path=pg_catalog,public,gosvt_governance_private
as $$
declare
  v_user uuid := (select auth.uid());
  v_roles text[] := coalesce(p_audience_roles,'{}'::text[]);
  v_allowed text[] := array[
    'student','teacher','guardian','school_owner','school_admin',
    'academic_director','coordinator','finance_manager'
  ]::text[];
  v_school_name text;
  v_recipients integer := 0;
  v_threads integer := 0;
begin
  if v_user is null or not gosvt_governance_private.platform_has_permission('communications.send') then
    raise exception 'platform_contact_not_authorized' using errcode='42501';
  end if;
  if p_school_id is null then
    raise exception 'platform_contact_school_required' using errcode='22023';
  end if;
  select s.name into v_school_name
  from public.virtual_schools s
  where s.id=p_school_id and s.status='active'
  for share;
  if not found then
    raise exception 'platform_contact_school_not_active' using errcode='22023';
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

  select count(*)::integer into v_recipients
  from (
    select sm.user_id
    from public.school_memberships sm
    where sm.school_id=p_school_id and sm.status='active'
      and sm.role=any(v_roles) and sm.user_id<>v_user
    group by sm.user_id
  ) eligible_recipients;
  if v_recipients=0 then
    raise exception 'platform_contact_no_recipients' using errcode='22023';
  end if;
  if v_recipients>5000 then
    raise exception 'platform_contact_audience_too_large' using errcode='22023';
  end if;

  with recipients as (
    select sm.user_id,array_agg(distinct sm.role order by sm.role) as roles
    from public.school_memberships sm
    where sm.school_id=p_school_id and sm.status='active'
      and sm.role=any(v_roles) and sm.user_id<>v_user
    group by sm.user_id
  ), threads as (
    insert into public.platform_contact_threads(
      manager_id,recipient_id,school_id,recipient_roles,subject_ar,subject_fr,subject_en
    )
    select v_user,r.user_id,p_school_id,r.roles,btrim(p_subject_ar),btrim(p_subject_fr),btrim(p_subject_en)
    from recipients r
    on conflict(manager_id,recipient_id,school_id) where school_id is not null do update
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
    'platform.contact_school_campaign_sent','virtual_school',p_school_id::text,btrim(p_reason),
    jsonb_build_object(
      'school_name',v_school_name,'audience_roles',v_roles,
      'recipient_count',v_recipients,'languages',array['ar','fr','en'],'scope','school'
    )
  );
  return query select v_recipients,v_threads,v_school_name;
end;
$$;
revoke all on function public.gosvt_platform_contact_send_to_school(uuid,text,text,text,text,text,text,text[],text) from public,anon;
grant execute on function public.gosvt_platform_contact_send_to_school(uuid,text,text,text,text,text,text,text[],text) to authenticated;

-- Additive v2 listing keeps the existing RPC contract available to older clients.
create or replace function public.gosvt_platform_contact_list_threads_v2(
  p_limit integer default 30,p_offset integer default 0
)
returns table(
 thread_id uuid,counterpart_id uuid,counterpart_name text,counterpart_role text,
 school_id uuid,school_name text,
 subject_ar text,subject_fr text,subject_en text,
 last_body_ar text,last_body_fr text,last_body_en text,
 last_sender_id uuid,unread_count bigint,updated_at timestamptz,total_count bigint
)
language plpgsql stable security definer
set search_path=pg_catalog,public,gosvt_governance_private
as $$
declare
 v_user uuid:=(select auth.uid());
 v_limit integer:=least(greatest(coalesce(p_limit,30),1),50);
 v_offset integer:=greatest(coalesce(p_offset,0),0);
begin
 if v_user is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if not gosvt_governance_private.platform_has_permission('communications.send')
    and not exists(select 1 from public.platform_contact_threads t where t.recipient_id=v_user) then
   return;
 end if;
 return query
 select t.id,
        case when t.manager_id=v_user then t.recipient_id else t.manager_id end,
        coalesce(p.display_name,'عضو المنصة'),
        case when t.manager_id=v_user then array_to_string(t.recipient_roles,',') else 'platform_manager' end,
        t.school_id,s.name,
        t.subject_ar,t.subject_fr,t.subject_en,
        m.body_ar,m.body_fr,m.body_en,m.sender_id,
        (select count(*) from public.platform_contact_messages unread
          where unread.thread_id=t.id and unread.sender_id<>v_user and unread.read_at is null),
        t.updated_at,count(*) over()::bigint
 from public.platform_contact_threads t
 left join public.profiles p on p.id=case when t.manager_id=v_user then t.recipient_id else t.manager_id end
 left join public.virtual_schools s on s.id=t.school_id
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
revoke all on function public.gosvt_platform_contact_list_threads_v2(integer,integer) from public,anon;
grant execute on function public.gosvt_platform_contact_list_threads_v2(integer,integer) to authenticated;

comment on function public.gosvt_platform_contact_send_to_school(uuid,text,text,text,text,text,text,text[],text) is
 'Sends a private multilingual campaign only to active members of one active institution. Enforces the 5000-recipient ceiling before writes and audits institution scope.';
comment on function public.gosvt_platform_contact_list_threads_v2(integer,integer) is
 'Backward-compatible thread listing that adds institution context while preserving participant-only visibility.';
