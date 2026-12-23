-- Private per-message notification events for the platform contact inbox.
-- Notification previews never contain message bodies; the recipient must open the protected thread.
create table if not exists public.platform_contact_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  thread_id uuid not null references public.platform_contact_threads(id) on delete cascade,
  message_id uuid not null unique references public.platform_contact_messages(id) on delete cascade,
  title_ar text not null,
  title_fr text not null,
  title_en text not null,
  message_ar text not null,
  message_fr text not null,
  message_en text not null,
  action_url text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists platform_contact_notifications_user_idx
  on public.platform_contact_notifications(user_id,created_at desc);

alter table public.platform_contact_notifications enable row level security;
revoke all on public.platform_contact_notifications from public,anon,authenticated;
grant select on public.platform_contact_notifications to authenticated;
drop policy if exists platform_contact_notifications_read_own
  on public.platform_contact_notifications;
create policy platform_contact_notifications_read_own
  on public.platform_contact_notifications
  for select to authenticated
  using (user_id=(select auth.uid()));

create or replace function gosvt_governance_private.platform_contact_create_notification()
returns trigger
language plpgsql
security definer
set search_path=pg_catalog,public,gosvt_governance_private
as $$
declare
  v_thread public.platform_contact_threads%rowtype;
  v_target uuid;
  v_from_manager boolean;
begin
  select * into v_thread
  from public.platform_contact_threads
  where id=new.thread_id;
  if not found then return new; end if;

  if new.sender_id=v_thread.manager_id then
    v_target:=v_thread.recipient_id;
    v_from_manager:=true;
  elsif new.sender_id=v_thread.recipient_id then
    v_target:=v_thread.manager_id;
    v_from_manager:=false;
  else
    return new;
  end if;

  insert into public.platform_contact_notifications(
    user_id,thread_id,message_id,
    title_ar,title_fr,title_en,message_ar,message_fr,message_en,action_url
  ) values (
    v_target,new.thread_id,new.id,
    case when v_from_manager then 'رسالة جديدة من إدارة المنصة' else 'رد جديد على مراسلة المنصة' end,
    case when v_from_manager then 'Nouveau message de la direction de la plateforme' else 'Nouvelle réponse à votre message' end,
    case when v_from_manager then 'New message from platform management' else 'New reply to your platform message' end,
    'افتح مركز المراسلات لقراءة الرسالة بأمان.',
    'Ouvrez la messagerie pour lire le message en toute sécurité.',
    'Open the messaging centre to read this message securely.',
    '/platform-messages.html?thread='||new.thread_id::text
  );
  return new;
end;
$$;
revoke all on function gosvt_governance_private.platform_contact_create_notification() from public,anon,authenticated;

drop trigger if exists platform_contact_message_notification
  on public.platform_contact_messages;
create trigger platform_contact_message_notification
after insert on public.platform_contact_messages
for each row execute function gosvt_governance_private.platform_contact_create_notification();

-- Extend the existing permission-checked read RPC so opening a thread clears
-- both message read receipts and the corresponding inbox notification events.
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
 update public.platform_contact_notifications n set read_at=now()
 where n.thread_id=p_thread_id and n.user_id=v_user and n.read_at is null;
 return v_count;
end;
$$;
revoke all on function public.gosvt_platform_contact_mark_read(uuid) from public,anon;
grant execute on function public.gosvt_platform_contact_mark_read(uuid) to authenticated;

-- Add only the user's own notification event table to the existing publication.
do $$
begin
  if exists(select 1 from pg_catalog.pg_publication where pubname='supabase_realtime')
     and not exists(
       select 1 from pg_catalog.pg_publication_tables
       where pubname='supabase_realtime'
         and schemaname='public'
         and tablename='platform_contact_notifications'
     ) then
    execute 'alter publication supabase_realtime add table public.platform_contact_notifications';
  end if;
end;
$$;

comment on table public.platform_contact_notifications is
 'Private per-message notification metadata. RLS exposes only each user’s own rows; message bodies are never included.';


-- Keep revoked manager threads readable by their recipient, but stop new replies
-- when the delegated manager no longer has the communications.send capability.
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
     (t.manager_id=v_user and gosvt_governance_private.platform_has_permission('communications.send'))
     or (
       t.recipient_id=v_user and (
         exists(
           select 1 from public.platform_staff_roles r
           where r.user_id=t.manager_id and r.is_active
             and 'communications.send'=any(r.permissions)
         )
         or exists(
           select 1 from public.profiles p
           where p.id=t.manager_id and p.role::text='admin'
         )
       )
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
