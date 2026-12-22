-- Notify learners and verified guardians when class homework is published or reviewed.
-- Notifications are written only by trusted database triggers; authenticated clients
-- retain their existing read/mark-as-read permissions and cannot insert notifications.

alter table public.user_notifications
  drop constraint if exists user_notifications_notification_type_check;

alter table public.user_notifications
  add constraint user_notifications_notification_type_check
  check (notification_type in (
    'meeting_invitation','meeting_started','meeting_cancelled',
    'homework_published','homework_graded','homework_returned'
  ));

create or replace function private.gosvt_notify_homework_published()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_should_notify boolean := false;
begin
  if tg_op = 'INSERT' then
    v_should_notify := new.is_published;
  else
    v_should_notify := new.is_published and not old.is_published;
  end if;

  if not v_should_notify then
    return new;
  end if;

  -- Notify active learners who are actually enrolled in this class.
  insert into public.user_notifications
    (user_id, notification_type, title, message, entity_id, action_url, payload)
  select distinct
    scm.student_id,
    'homework_published',
    'واجب جديد في قسمك',
    'نشر أستاذك واجباً جديداً: ' || new.title,
    new.id,
    '/school-student.html',
    pg_catalog.jsonb_build_object(
      'homework_id', new.id, 'school_id', new.school_id, 'class_id', new.class_id
    )
  from public.school_class_members scm
  join public.school_memberships sm
    on sm.school_id = scm.school_id
   and sm.user_id = scm.student_id
   and sm.role = 'student'
   and sm.status = 'active'
  where scm.school_id = new.school_id
    and scm.class_id = new.class_id
    and scm.status = 'active'
  on conflict (user_id, notification_type, entity_id) do update
    set title = excluded.title,
        message = excluded.message,
        action_url = excluded.action_url,
        payload = excluded.payload,
        created_at = pg_catalog.now(),
        read_at = null;

  -- Notify only guardians with an active, verified link to an active learner.
  insert into public.user_notifications
    (user_id, notification_type, title, message, entity_id, action_url, payload)
  select distinct
    g.guardian_id,
    'homework_published',
    'واجب جديد لأحد أبنائك',
    'نشر الأستاذ واجباً جديداً للقسم: ' || new.title,
    new.id,
    '/school-guardian.html',
    pg_catalog.jsonb_build_object(
      'homework_id', new.id, 'school_id', new.school_id, 'class_id', new.class_id,
      'student_id', g.student_id
    )
  from public.school_guardian_students g
  join public.school_class_members scm
    on scm.school_id = g.school_id
   and scm.student_id = g.student_id
   and scm.class_id = new.class_id
   and scm.status = 'active'
  join public.school_memberships sm
    on sm.school_id = g.school_id
   and sm.user_id = g.guardian_id
   and sm.role = 'guardian'
   and sm.status = 'active'
  where g.school_id = new.school_id
    and g.status = 'active'
    and g.verified_at is not null
  on conflict (user_id, notification_type, entity_id) do update
    set title = excluded.title,
        message = excluded.message,
        action_url = excluded.action_url,
        payload = excluded.payload,
        created_at = pg_catalog.now(),
        read_at = null;

  return new;
end;
$$;

revoke all on function private.gosvt_notify_homework_published()
  from public, anon, authenticated;

drop trigger if exists school_homework_notify_published on public.school_homework;
create trigger school_homework_notify_published
after insert or update of is_published on public.school_homework
for each row execute function private.gosvt_notify_homework_published();

create or replace function private.gosvt_notify_homework_reviewed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_notification_type text;
  v_title text;
  v_message text;
begin
  if new.status is not distinct from old.status
     or new.status not in ('graded', 'returned') then
    return new;
  end if;

  if new.status = 'graded' then
    v_notification_type := 'homework_graded';
    v_title := 'تم تصحيح واجبك';
    v_message := 'أضاف الأستاذ نقطة وملاحظات إلى أحد واجباتك.';
  else
    v_notification_type := 'homework_returned';
    v_title := 'أعاد الأستاذ واجبك للمراجعة';
    v_message := 'راجع ملاحظات الأستاذ ثم أعد إرسال الواجب.';
  end if;

  insert into public.user_notifications
    (user_id, notification_type, title, message, entity_id, action_url, payload)
  values (
    new.student_id,
    v_notification_type,
    v_title,
    v_message,
    new.id,
    '/school-student.html',
    pg_catalog.jsonb_build_object(
      'homework_id', new.homework_id, 'submission_id', new.id,
      'school_id', new.school_id, 'class_id', new.class_id, 'status', new.status
    )
  )
  on conflict (user_id, notification_type, entity_id) do update
    set title = excluded.title,
        message = excluded.message,
        action_url = excluded.action_url,
        payload = excluded.payload,
        created_at = pg_catalog.now(),
        read_at = null;

  -- A guardian notification contains no answer text or private teacher notes.
  insert into public.user_notifications
    (user_id, notification_type, title, message, entity_id, action_url, payload)
  select distinct
    g.guardian_id,
    v_notification_type,
    case when new.status = 'graded'
      then 'تم تصحيح واجب ابنك'
      else 'أعاد الأستاذ واجب ابنك للمراجعة'
    end,
    case when new.status = 'graded'
      then 'أصبحت نتيجة أحد الواجبات متاحة في فضاء الأسرة.'
      else 'هناك واجب أعاده الأستاذ للمراجعة في فضاء الأسرة.'
    end,
    new.id,
    '/school-guardian.html',
    pg_catalog.jsonb_build_object(
      'homework_id', new.homework_id, 'submission_id', new.id,
      'school_id', new.school_id, 'class_id', new.class_id,
      'student_id', new.student_id, 'status', new.status
    )
  from public.school_guardian_students g
  join public.school_class_members scm
    on scm.school_id = g.school_id
   and scm.student_id = g.student_id
   and scm.class_id = new.class_id
   and scm.status = 'active'
  join public.school_memberships sm
    on sm.school_id = g.school_id
   and sm.user_id = g.guardian_id
   and sm.role = 'guardian'
   and sm.status = 'active'
  where g.school_id = new.school_id
    and g.student_id = new.student_id
    and g.status = 'active'
    and g.verified_at is not null
  on conflict (user_id, notification_type, entity_id) do update
    set title = excluded.title,
        message = excluded.message,
        action_url = excluded.action_url,
        payload = excluded.payload,
        created_at = pg_catalog.now(),
        read_at = null;

  return new;
end;
$$;

revoke all on function private.gosvt_notify_homework_reviewed()
  from public, anon, authenticated;

drop trigger if exists school_homework_submission_notify_reviewed
  on public.school_homework_submissions;
create trigger school_homework_submission_notify_reviewed
after update of status on public.school_homework_submissions
for each row execute function private.gosvt_notify_homework_reviewed();

comment on function private.gosvt_notify_homework_published() is
  'Creates in-app notifications for active enrolled learners and their active verified guardians when homework becomes published.';
comment on function private.gosvt_notify_homework_reviewed() is
  'Creates in-app notifications for a learner and active verified guardians when a submission is graded or returned.';
