-- Enforce school ownership and valid role pairs for every guardian-child link.
alter table public.school_guardian_students
  add constraint school_guardian_students_school_fk
  foreign key (school_id) references public.virtual_schools(id) on delete cascade;

create or replace function private.gosvt_validate_guardian_student_link()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.school_memberships gm
    where gm.school_id = new.school_id
      and gm.user_id = new.guardian_id
      and gm.role = 'guardian'
      and gm.status = 'active'
  ) then
    raise exception 'An active guardian membership is required in this school';
  end if;
  if not exists (
    select 1 from public.school_memberships sm
    where sm.school_id = new.school_id
      and sm.user_id = new.student_id
      and sm.role = 'student'
      and sm.status = 'active'
  ) then
    raise exception 'An active student membership is required in this school';
  end if;
  if new.status = 'active' and (new.verified_by is null or new.verified_at is null) then
    raise exception 'School verification is required before activating this relationship';
  end if;
  return new;
end;
$$;

revoke all on function private.gosvt_validate_guardian_student_link() from public, anon, authenticated;
drop trigger if exists school_guardian_student_link_validate on public.school_guardian_students;
create trigger school_guardian_student_link_validate
before insert or update on public.school_guardian_students
for each row execute function private.gosvt_validate_guardian_student_link();
