-- Make the virtual-school lifecycle state authoritative for every
-- policy and workflow that delegates membership checks to this helper.
-- Active memberships keep normal access only while the school is active.
-- Core school management roles retain access to manage/recover inactive schools.
create or replace function private.gosvt_is_school_member(
  p_school_id uuid,
  p_roles text[] default null
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1
    from public.school_memberships sm
    join public.virtual_schools vs
      on vs.id = sm.school_id
    where sm.school_id = p_school_id
      and sm.user_id = auth.uid()
      and sm.status = 'active'
      and (p_roles is null or sm.role = any(p_roles))
      and (
        vs.status = 'active'
        or sm.role = any(array[
          'school_owner',
          'school_admin',
          'academic_director',
          'coordinator'
        ]::text[])
      )
  );
$$;

-- Preserve the existing least-privilege execution boundary.
revoke all on function private.gosvt_is_school_member(uuid,text[]) from public, anon;
grant execute on function private.gosvt_is_school_member(uuid,text[]) to authenticated;

comment on function private.gosvt_is_school_member(uuid,text[]) is
  'Checks active school membership and blocks learner, teacher, guardian and finance access while the school is draft, suspended or archived. Core school management roles retain access for administration and recovery.';
