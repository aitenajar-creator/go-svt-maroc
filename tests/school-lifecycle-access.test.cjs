const test=require('node:test');
const assert=require('node:assert/strict');
const {PGlite}=require('@electric-sql/pglite');
const {source}=require('./helpers.cjs');

const school='10000000-0000-0000-0000-000000000001';
const users={
  student:'00000000-0000-0000-0000-000000000001',
  teacher:'00000000-0000-0000-0000-000000000003',
  guardian:'00000000-0000-0000-0000-000000000005',
  coordinator:'00000000-0000-0000-0000-000000000006'
};

test('school lifecycle blocks learner, teacher, guardian and finance access but preserves school management recovery access',async()=>{
  const db=new PGlite();
  const as=async id=>{
    await db.exec('reset role;');
    await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
    await db.exec('set role authenticated;');
  };
  const admin=async()=>db.exec('reset role;');
  try{
    await db.exec(source('tests/fixtures/class-group-chat.sql'));
    await db.exec(`
      create or replace function private.gosvt_is_school_member(p_school_id uuid,p_roles text[] default null)
      returns boolean language sql stable security definer set search_path = ''
      as $$
        select auth.uid() is not null and exists (
          select 1 from public.school_memberships sm
          where sm.school_id=p_school_id and sm.user_id=auth.uid()
            and sm.status='active' and (p_roles is null or sm.role=any(p_roles))
        );
      $$;
      revoke all on function private.gosvt_is_school_member(uuid,text[]) from public,anon;
      grant execute on function private.gosvt_is_school_member(uuid,text[]) to authenticated;
    `);
    await db.exec(source('supabase/migrations/20261223200100_enforce_school_lifecycle_access.sql'));

    await as(users.student);
    assert.equal((await db.query('select private.gosvt_is_school_member($1,array[\'student\']::text[]) as ok',[school])).rows[0].ok,true);
    await as(users.teacher);
    assert.equal((await db.query('select private.gosvt_is_school_member($1,array[\'teacher\']::text[]) as ok',[school])).rows[0].ok,true);
    await as(users.guardian);
    assert.equal((await db.query('select private.gosvt_is_school_member($1,array[\'guardian\']::text[]) as ok',[school])).rows[0].ok,true);
    await as(users.coordinator);
    assert.equal((await db.query('select private.gosvt_is_school_member($1,null) as ok',[school])).rows[0].ok,true);

    await admin();
    await db.query("update public.virtual_schools set status='suspended' where id=$1",[school]);
    for(const [user,role] of [[users.student,'student'],[users.teacher,'teacher'],[users.guardian,'guardian']]){
      await as(user);
      assert.equal((await db.query('select private.gosvt_is_school_member($1,array[$2]::text[]) as ok',[school,role])).rows[0].ok,false,role+' must be blocked while suspended');
      assert.equal((await db.query('select private.gosvt_is_school_member($1,null) as ok',[school])).rows[0].ok,false,role+' must not inherit another role');
    }
    // This teacher also has a finance_manager membership. Neither role may
    // bypass the inactive-school gate or widen the requested teacher role.
    await as(users.teacher);
    assert.equal((await db.query("select private.gosvt_is_school_member($1,array['finance_manager']::text[]) as ok",[school])).rows[0].ok,false);
    await as(users.coordinator);
    assert.equal((await db.query("select private.gosvt_is_school_member($1,array['coordinator']::text[]) as ok",[school])).rows[0].ok,true);
    assert.equal((await db.query('select private.gosvt_is_school_member($1,null) as ok',[school])).rows[0].ok,true);

    await admin();
    for(const status of ['draft','archived']){
      await db.query('update public.virtual_schools set status=$1 where id=$2',[status,school]);
      await as(users.student);
      assert.equal((await db.query("select private.gosvt_is_school_member($1,array['student']::text[]) as ok",[school])).rows[0].ok,false,status);
      await as(users.coordinator);
      assert.equal((await db.query("select private.gosvt_is_school_member($1,array['coordinator']::text[]) as ok",[school])).rows[0].ok,true,status);
      await admin();
    }

    await db.query("update public.virtual_schools set status='active' where id=$1",[school]);
    await db.query("update public.school_memberships set status='suspended' where school_id=$1 and user_id=$2 and role='coordinator'",[school,users.coordinator]);
    await as(users.coordinator);
    assert.equal((await db.query("select private.gosvt_is_school_member($1,array['coordinator']::text[]) as ok",[school])).rows[0].ok,false,'suspended membership must remain blocked');
  }finally{
    await db.close();
  }
});

test('lifecycle gate preserves a stable security-definer helper and least-privilege grants',()=>{
  const sql=source('supabase/migrations/20261223200100_enforce_school_lifecycle_access.sql');
  assert.match(sql,/join public\.virtual_schools vs[\s\S]*vs\.status = 'active'/);
  assert.match(sql,/sm\.status = 'active'/);
  assert.match(sql,/school_owner[\s\S]*school_admin[\s\S]*academic_director[\s\S]*coordinator/);
  assert.match(sql,/language sql\s+stable\s+security definer\s+set search_path = ''/i);
  assert.match(sql,/revoke all on function private\.gosvt_is_school_member\(uuid,text\[\]\) from public, anon/i);
  assert.match(sql,/grant execute on function private\.gosvt_is_school_member\(uuid,text\[\]\) to authenticated/i);
});
