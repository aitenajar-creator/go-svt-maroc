-- Role-scoped, read-only school member directory.
-- School owner/admin/academic director can inspect the school roster.
-- Coordinators are limited to learners in active classes and teachers assigned to active classes.
-- Finance managers deliberately receive no roster access.

create or replace function public.gosvt_school_admin_list_members(
  p_school_id uuid,
  p_role text default 'all',
  p_search text default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  user_id uuid,
  display_name text,
  member_role text,
  membership_status text,
  joined_at timestamptz,
  class_names text[]
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_role text;
  v_filter text := coalesce(p_role, 'all');
  v_search text := nullif(btrim(p_search), '');
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
begin
  if v_actor is null or p_school_id is null then
    raise exception 'school_directory_not_authorized' using errcode = '42501';
  end if;
  if v_filter not in ('all','student','teacher') then
    raise exception 'invalid_school_directory_role' using errcode = '22023';
  end if;

  select sm.role into v_role
  from public.school_memberships sm
  join public.virtual_schools vs on vs.id = sm.school_id
  where sm.school_id = p_school_id
    and sm.user_id = v_actor
    and sm.status = 'active'
    and vs.status = 'active'
  limit 1;

  if v_role is null or v_role not in
    ('school_owner','school_admin','academic_director','coordinator') then
    raise exception 'school_directory_not_authorized' using errcode = '42501';
  end if;

  return query
  with scoped_members as (
    select sm.user_id, sm.role, sm.status, sm.joined_at,
      array(
        select distinct linked.class_name
        from (
          select c.name as class_name
          from public.school_class_members scm
          join public.school_classes c on c.id=scm.class_id and c.school_id=scm.school_id
          where sm.role='student' and scm.school_id=p_school_id
            and scm.student_id=sm.user_id and scm.status='active' and c.status='active'
          union all
          select c.name
          from public.school_teacher_assignments sta
          join public.school_classes c on c.id=sta.class_id and c.school_id=sta.school_id
          where sm.role='teacher' and sta.school_id=p_school_id
            and sta.teacher_id=sm.user_id and sta.status='active' and c.status='active'
        ) linked
        order by linked.class_name
      )::text[] as class_names
    from public.school_memberships sm
    where sm.school_id = p_school_id
      and sm.status in ('active','invited','suspended')
      and sm.role in ('student','teacher')
      and (v_filter = 'all' or sm.role = v_filter)
      and (
        v_role in ('school_owner','school_admin','academic_director')
        or (
          v_role = 'coordinator'
          and (
            (sm.role = 'student' and exists (
              select 1 from public.school_class_members scm
              join public.school_classes c on c.id=scm.class_id and c.school_id=scm.school_id
              where scm.school_id=p_school_id and scm.student_id=sm.user_id
                and scm.status='active' and c.status='active'
            ))
            or (sm.role = 'teacher' and exists (
              select 1 from public.school_teacher_assignments sta
              join public.school_classes c on c.id=sta.class_id and c.school_id=sta.school_id
              where sta.school_id=p_school_id and sta.teacher_id=sm.user_id
                and sta.status='active' and c.status='active'
            ))
          )
        )
      )
  )
  select m.user_id,
    coalesce(nullif(btrim(p.display_name), ''), '—')::text,
    m.role::text, m.status::text, m.joined_at, m.class_names
  from scoped_members m
  join public.profiles p on p.id=m.user_id
  where v_search is null or p.display_name ilike '%' || replace(replace(replace(v_search, '\\', '\\\\'), '%', '\\%'), '_', '\\_') || '%'
  order by m.role, p.display_name, m.joined_at desc
  limit v_limit offset v_offset;
end;
$$;

revoke all on function public.gosvt_school_admin_list_members(uuid,text,text,integer,integer) from public, anon;
grant execute on function public.gosvt_school_admin_list_members(uuid,text,text,integer,integer) to authenticated;

comment on function public.gosvt_school_admin_list_members(uuid,text,text,integer,integer)
is 'Read-only school roster. School leadership sees the full teaching/student roster; coordinators see only members connected to active classes; finance managers are denied.';
