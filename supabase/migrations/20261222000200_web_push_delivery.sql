-- Device subscriptions and server-side Web Push delivery for school notifications.
-- This migration is stacked on 20261222000100_school_homework_notifications.sql.
create extension if not exists pg_net;

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  expiration_time timestamptz,
  user_agent text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint push_subscriptions_endpoint_length check (length(endpoint) between 1 and 2048),
  constraint push_subscriptions_key_lengths check (length(p256dh) between 1 and 256 and length(auth) between 1 and 256)
);

create index if not exists push_subscriptions_user_id_idx
  on public.push_subscriptions(user_id);

alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;
grant select, insert, update, delete on public.push_subscriptions to authenticated;
grant all on public.push_subscriptions to service_role;

drop policy if exists push_subscriptions_select_own on public.push_subscriptions;
create policy push_subscriptions_select_own on public.push_subscriptions
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists push_subscriptions_insert_own on public.push_subscriptions;
create policy push_subscriptions_insert_own on public.push_subscriptions
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists push_subscriptions_update_own on public.push_subscriptions;
create policy push_subscriptions_update_own on public.push_subscriptions
  for update to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
drop policy if exists push_subscriptions_delete_own on public.push_subscriptions;
create policy push_subscriptions_delete_own on public.push_subscriptions
  for delete to authenticated using (user_id = (select auth.uid()));

comment on table public.push_subscriptions is
  'Private Web Push endpoints owned by the authenticated account. Private key material is never stored here.';

create or replace function private.gosvt_dispatch_user_notification_push()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_function_url text;
  v_service_role_key text;
  v_webhook_secret text;
  v_headers jsonb;
  v_body jsonb;
begin
  select decrypted_secret into v_function_url
  from vault.decrypted_secrets where name = 'gosvt_push_function_url' limit 1;
  select decrypted_secret into v_service_role_key
  from vault.decrypted_secrets where name = 'gosvt_push_service_role_key' limit 1;
  select decrypted_secret into v_webhook_secret
  from vault.decrypted_secrets where name = 'gosvt_push_webhook_secret' limit 1;

  -- Missing deployment secrets must not block in-app notification creation.
  if coalesce(v_function_url, '') = '' or coalesce(v_service_role_key, '') = ''
     or coalesce(v_webhook_secret, '') = '' then
    return new;
  end if;

  v_headers := jsonb_build_object(
    'Content-Type', 'application/json',
    'Authorization', 'Bearer ' || v_service_role_key,
    'x-gosvt-push-secret', v_webhook_secret
  );
  v_body := jsonb_build_object(
    'record', jsonb_build_object(
      'id', new.id,
      'user_id', new.user_id,
      'title', new.title,
      'message', new.message,
      'action_url', new.action_url,
      'notification_type', new.notification_type
    )
  );

  perform net.http_post(
    url := rtrim(v_function_url, '/') || '/functions/v1/send-push-notification',
    headers := v_headers,
    body := v_body,
    timeout_milliseconds := 5000
  );
  return new;
end;
$$;

revoke all on function private.gosvt_dispatch_user_notification_push() from public, anon, authenticated;

drop trigger if exists user_notifications_dispatch_push on public.user_notifications;
create trigger user_notifications_dispatch_push
after insert on public.user_notifications
for each row execute function private.gosvt_dispatch_user_notification_push();
