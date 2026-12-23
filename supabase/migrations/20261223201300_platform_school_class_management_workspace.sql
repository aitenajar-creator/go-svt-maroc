-- Audited, tenant-scoped read model for delegated platform school-class managers.
-- The browser receives only the selected school's roster and operational metadata.
create or replace function public.gosvt_platform_school_class_workspace(
  p_school_id uuid
) returns jsonb
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, gosvt_governance_private
as $$
declare
  v_result jsonb;
begin
  if (select auth.uid()) is null
     or not gosvt_governance_private.platform_has_permission('schools.manage') then
    raise exception 'platform_school_manage_not_authorized' using errcode = '42501';
  end if;

  if p_school_id is null or not exists (
    select 1 from public.virtual_schools s where s.id = p_school_id
  ) then
    raise exception 'platform_school_not_found' using errcode = 'P0002';
  end if;

  perform gosvt_governance_private.platform_audit_append(
    'platform.school_class_workspace_viewed',
    'school',
    p_school_id::text,
    'Authorized delegated school class workspace access',
    jsonb_build_object('workspace', 'class_operations')
  );

  select jsonb_build_object(
    'school', (
      select jsonb_build_object(
        'id', s.id,
        'name', s.name,
        'slug', s.slug,
        'status', s.status,
        'timezone', s.timezone
      )
      from public.virtual_schools s
      where s.id = p_school_id
    ),
    'counts', jsonb_build_object(
      'members', (select count(*) from public.school_memberships sm where sm.school_id=p_school_id and sm.status='active'),
      'students', (select count(*) from public.school_memberships sm where sm.school_id=p_school_id and sm.status='active' and sm.role='student'),
      'teachers', (select count(*) from public.school_memberships sm where sm.school_id=p_school_id and sm.status='active' and sm.role='teacher'),
      'classes', (select count(*) from public.school_classes c where c.school_id=p_school_id and c.status='active')
    ),
    'current_year', (
      select jsonb_build_object('id', ay.id, 'name', ay.name, 'starts_on', ay.starts_on, 'ends_on', ay.ends_on, 'status', ay.status)
      from public.school_academic_years ay
      where ay.school_id=p_school_id and ay.status='current'
      order by ay.starts_on desc
      limit 1
    ),
    'years', coalesce((
      select jsonb_agg(jsonb_build_object('id', ay.id, 'name', ay.name, 'starts_on', ay.starts_on, 'ends_on', ay.ends_on, 'status', ay.status) order by ay.starts_on desc)
      from public.school_academic_years ay where ay.school_id=p_school_id
    ), '[]'::jsonb),
    'departments', coalesce((
      select jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name, 'slug', d.slug) order by d.name)
      from public.school_departments d where d.school_id=p_school_id
    ), '[]'::jsonb),
    'classes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'name', c.name, 'code', c.code, 'study_level', c.study_level,
        'study_track', c.study_track, 'status', c.status, 'academic_year_id', c.academic_year_id,
        'capacity', c.capacity
      ) order by c.name)
      from public.school_classes c where c.school_id=p_school_id
    ), '[]'::jsonb),
    'students', coalesce((
      select jsonb_agg(jsonb_build_object('user_id', sm.user_id, 'display_name', coalesce(p.display_name, '')) order by p.display_name)
      from public.school_memberships sm
      join public.profiles p on p.id=sm.user_id
      where sm.school_id=p_school_id and sm.role='student' and sm.status='active'
    ), '[]'::jsonb),
    'teachers', coalesce((
      select jsonb_agg(jsonb_build_object('user_id', sm.user_id, 'display_name', coalesce(p.display_name, '')) order by p.display_name)
      from public.school_memberships sm
      join public.profiles p on p.id=sm.user_id
      where sm.school_id=p_school_id and sm.role='teacher' and sm.status='active'
    ), '[]'::jsonb),
    'subjects', coalesce((
      select jsonb_agg(jsonb_build_object('id', ts.id, 'name', ts.name) order by ts.name)
      from public.tutoring_subjects ts where ts.is_active=true
    ), '[]'::jsonb),
    'assignments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', sta.id, 'class_id', sta.class_id, 'teacher_id', sta.teacher_id,
        'subject_id', sta.subject_id, 'weekly_hours', sta.weekly_hours, 'status', sta.status
      ) order by sta.created_at desc nulls last)
      from public.school_teacher_assignments sta
      where sta.school_id=p_school_id and sta.status in ('active','paused')
    ), '[]'::jsonb),
    'enrollments', coalesce((
      select jsonb_agg(jsonb_build_object('class_id', scm.class_id, 'student_id', scm.student_id) order by scm.class_id, scm.student_id)
      from public.school_class_members scm
      where scm.school_id=p_school_id and scm.status='active'
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.gosvt_platform_school_class_workspace(uuid) from public, anon;
grant execute on function public.gosvt_platform_school_class_workspace(uuid) to authenticated;

comment on function public.gosvt_platform_school_class_workspace(uuid) is
  'Returns an audited, selected-school-only class operations read model for delegated schools.manage managers.';
