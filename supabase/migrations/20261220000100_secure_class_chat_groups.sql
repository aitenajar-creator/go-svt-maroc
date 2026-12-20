-- Secure class-group messaging, isolated from existing direct conversations.
-- Group attachments are intentionally not enabled in this migration.

create table if not exists public.chat_group_conversations (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.virtual_schools(id) on delete cascade,
  class_id uuid not null,
  name text not null check (char_length(btrim(name)) between 2 and 100),
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chat_group_conversations_class_school_fkey
    foreign key (class_id, school_id)
    references public.school_classes(id, school_id) on delete cascade,
  constraint chat_group_conversations_one_per_class unique (school_id, class_id)
);

create table if not exists public.chat_group_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.chat_group_conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 5000),
  created_at timestamptz not null default now()
);

create index if not exists chat_group_messages_group_created_idx
  on public.chat_group_messages(group_id, created_at desc);

-- Group attachments use a separate path namespace inside the existing private bucket.
alter table public.chat_group_messages
  add column if not exists attachment_path text,
  add column if not exists attachment_name text,
  add column if not exists attachment_mime text,
  add column if not exists attachment_size bigint;

do $
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.chat_group_messages'::regclass
      and conname = 'chat_group_messages_attachment_consistency'
  ) then
    alter table public.chat_group_messages
      add constraint chat_group_messages_attachment_consistency
      check (
        (
          attachment_path is null
          and attachment_name is null
          and attachment_mime is null
          and attachment_size is null
        )
        or
        (
          attachment_path is not null
          and attachment_name is not null
          and attachment_mime = any (array[
            'image/jpeg'::text,'image/png'::text,'image/webp'::text,'application/pdf'::text
          ])
          and attachment_size between 1 and 10485760
          and attachment_path like ('groups/' || group_id::text || '/' || sender_id::text || '/%')
        )
      );
  end if;
end $;

create table if not exists public.chat_group_message_reads (
  message_id uuid not null references public.chat_group_messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

create index if not exists chat_group_message_reads_user_idx
  on public.chat_group_message_reads(user_id, read_at desc);

create or replace function private.gosvt_is_chat_group_member(
  p_group_id uuid,
  p_user_id uuid
) returns boolean
language sql
stable
security definer
set search_path = public, private, pg_temp
as $$
  select exists (
    select 1
    from public.chat_group_conversations g
    join public.school_classes c
      on c.id = g.class_id
     and c.school_id = g.school_id
     and c.status = 'active'
    join public.school_memberships sm
      on sm.school_id = g.school_id
     and sm.user_id = p_user_id
     and sm.status = 'active'
    where g.id = p_group_id
      and (
        (
          sm.role = 'student'
          and exists (
            select 1 from public.school_class_members scm
            where scm.school_id = g.school_id
              and scm.class_id = g.class_id
              and scm.student_id = p_user_id
              and scm.status = 'active'
          )
        )
        or (
          sm.role = 'teacher'
          and exists (
            select 1 from public.school_teacher_assignments sta
            where sta.school_id = g.school_id
              and sta.class_id = g.class_id
              and sta.teacher_id = p_user_id
              and sta.status = 'active'
          )
        )
        or sm.role in ('school_owner','school_admin','academic_director','coordinator')
      )
  );
$$;

revoke all on function private.gosvt_is_chat_group_member(uuid, uuid) from public;
grant execute on function private.gosvt_is_chat_group_member(uuid, uuid) to authenticated;

create or replace function public.create_class_chat_group(
  p_class_id uuid,
  p_name text default null
) returns public.chat_group_conversations
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_school uuid;
  v_class_name text;
  v_role text;
  v_group public.chat_group_conversations;
begin
  if v_user is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select c.school_id, c.name
    into v_school, v_class_name
  from public.school_classes c
  where c.id = p_class_id and c.status = 'active';

  if v_school is null then
    raise exception 'Class not found or inactive' using errcode = 'P0002';
  end if;

  select sm.role into v_role
  from public.school_memberships sm
  where sm.school_id = v_school
    and sm.user_id = v_user
    and sm.status = 'active'
  order by case sm.role
    when 'school_owner' then 1
    when 'school_admin' then 2
    when 'academic_director' then 3
    when 'coordinator' then 4
    when 'teacher' then 5
    else 99 end
  limit 1;

  if v_role is null then
    raise exception 'Active school membership required' using errcode = '42501';
  end if;

  if v_role not in ('school_owner','school_admin','academic_director','coordinator')
     and not (
       v_role = 'teacher'
       and exists (
         select 1 from public.school_teacher_assignments sta
         where sta.school_id = v_school
           and sta.class_id = p_class_id
           and sta.teacher_id = v_user
           and sta.status = 'active'
       )
     ) then
    raise exception 'Not authorized to create this class group' using errcode = '42501';
  end if;

  insert into public.chat_group_conversations
    (school_id, class_id, name, created_by)
  values
    (v_school, p_class_id,
     left(coalesce(nullif(btrim(p_name), ''), v_class_name || ' · مجموعة القسم'), 100),
     v_user)
  on conflict (school_id, class_id) do nothing;

  select * into v_group
  from public.chat_group_conversations
  where school_id = v_school and class_id = p_class_id;

  return v_group;
end;
$$;

revoke all on function public.create_class_chat_group(uuid, text) from public;
grant execute on function public.create_class_chat_group(uuid, text) to authenticated;

alter table public.chat_group_conversations enable row level security;
alter table public.chat_group_messages enable row level security;
alter table public.chat_group_message_reads enable row level security;

drop policy if exists chat_group_conversations_select_members on public.chat_group_conversations;
create policy chat_group_conversations_select_members
on public.chat_group_conversations for select to authenticated
using (private.gosvt_is_chat_group_member(id, auth.uid()));

drop policy if exists chat_group_messages_select_members on public.chat_group_messages;
create policy chat_group_messages_select_members
on public.chat_group_messages for select to authenticated
using (private.gosvt_is_chat_group_member(group_id, auth.uid()));

drop policy if exists chat_group_messages_insert_members on public.chat_group_messages;
create policy chat_group_messages_insert_members
on public.chat_group_messages for insert to authenticated
with check (
  sender_id = auth.uid()
  and private.gosvt_is_chat_group_member(group_id, auth.uid())
);

drop policy if exists chat_group_message_reads_select_members on public.chat_group_message_reads;
create policy chat_group_message_reads_select_members
on public.chat_group_message_reads for select to authenticated
using (
  private.gosvt_is_chat_group_member(
    (select m.group_id from public.chat_group_messages m where m.id = message_id),
    auth.uid()
  )
);

drop policy if exists chat_group_message_reads_insert_self on public.chat_group_message_reads;
create policy chat_group_message_reads_insert_self
on public.chat_group_message_reads for insert to authenticated
with check (
  user_id = auth.uid()
  and exists (
    select 1 from public.chat_group_messages m
    where m.id = message_id
      and m.sender_id <> auth.uid()
      and private.gosvt_is_chat_group_member(m.group_id, auth.uid())
  )
);

grant select on public.chat_group_conversations to authenticated;
grant select, insert on public.chat_group_messages to authenticated;
grant select, insert on public.chat_group_message_reads to authenticated;

-- Storage access is scoped to group membership and the uploader's own folder.
drop policy if exists chat_group_attachments_select_members on storage.objects;
create policy chat_group_attachments_select_members
on storage.objects for select to authenticated
using (
  bucket_id = 'chat-attachments'
  and (storage.foldername(name))[1] = 'groups'
  and case
    when (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'chat_group_messages'
     ) then
    alter publication supabase_realtime add table public.chat_group_messages;
  end if;
end $$;

-- Keep class groups ordered by their most recent activity.
create or replace function private.gosvt_touch_chat_group_updated_at()
returns trigger
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
begin
  update public.chat_group_conversations
  set updated_at = now()
  where id = new.group_id;
  return new;
end;
$$;

drop trigger if exists chat_group_messages_touch_parent on public.chat_group_messages;
create trigger chat_group_messages_touch_parent
after insert on public.chat_group_messages
for each row execute function private.gosvt_touch_chat_group_updated_at();

    then private.gosvt_is_chat_group_member(((storage.foldername(name))[2])::uuid, auth.uid())
    else false
  end
);

drop policy if exists chat_group_attachments_insert_members on storage.objects;
create policy chat_group_attachments_insert_members
on storage.objects for insert to authenticated
with check (
  bucket_id = 'chat-attachments'
  and (storage.foldername(name))[1] = 'groups'
  and (storage.foldername(name))[3] = auth.uid()::text
  and case
    when (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'chat_group_messages'
     ) then
    alter publication supabase_realtime add table public.chat_group_messages;
  end if;
end $$;

-- Keep class groups ordered by their most recent activity.
create or replace function private.gosvt_touch_chat_group_updated_at()
returns trigger
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
begin
  update public.chat_group_conversations
  set updated_at = now()
  where id = new.group_id;
  return new;
end;
$$;

drop trigger if exists chat_group_messages_touch_parent on public.chat_group_messages;
create trigger chat_group_messages_touch_parent
after insert on public.chat_group_messages
for each row execute function private.gosvt_touch_chat_group_updated_at();

    then private.gosvt_is_chat_group_member(((storage.foldername(name))[2])::uuid, auth.uid())
    else false
  end
);

drop policy if exists chat_group_attachments_delete_owner on storage.objects;
create policy chat_group_attachments_delete_owner
on storage.objects for delete to authenticated
using (
  bucket_id = 'chat-attachments'
  and (storage.foldername(name))[1] = 'groups'
  and (storage.foldername(name))[3] = auth.uid()::text
  and case
    when (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'chat_group_messages'
     ) then
    alter publication supabase_realtime add table public.chat_group_messages;
  end if;
end $$;

-- Keep class groups ordered by their most recent activity.
create or replace function private.gosvt_touch_chat_group_updated_at()
returns trigger
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
begin
  update public.chat_group_conversations
  set updated_at = now()
  where id = new.group_id;
  return new;
end;
$$;

drop trigger if exists chat_group_messages_touch_parent on public.chat_group_messages;
create trigger chat_group_messages_touch_parent
after insert on public.chat_group_messages
for each row execute function private.gosvt_touch_chat_group_updated_at();

    then exists (
      select 1 from public.chat_group_conversations g
      where g.id = ((storage.foldername(name))[2])::uuid
    )
    else false
  end
);

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'chat_group_messages'
     ) then
    alter publication supabase_realtime add table public.chat_group_messages;
  end if;
end $$;

-- Keep class groups ordered by their most recent activity.
create or replace function private.gosvt_touch_chat_group_updated_at()
returns trigger
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
begin
  update public.chat_group_conversations
  set updated_at = now()
  where id = new.group_id;
  return new;
end;
$$;

drop trigger if exists chat_group_messages_touch_parent on public.chat_group_messages;
create trigger chat_group_messages_touch_parent
after insert on public.chat_group_messages
for each row execute function private.gosvt_touch_chat_group_updated_at();
