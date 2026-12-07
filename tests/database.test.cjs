const test=require('node:test');
const assert=require('node:assert/strict');
const {PGlite}=require('@electric-sql/pglite');
const {source}=require('./helpers.cjs');
const student='00000000-0000-0000-0000-000000000001';
const other='00000000-0000-0000-0000-000000000002';
const teacher='00000000-0000-0000-0000-000000000003';
const question='30000000-0000-0000-0000-000000000001';
const first='10000000-0000-0000-0000-000000000001',second='10000000-0000-0000-0000-000000000002';

test('new MAIN migrations run against an isolated PostgreSQL fixture',async t=>{
  const db=new PGlite();
  const as=async id=>{await db.exec('reset role;');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec('set role authenticated;');};
  const remove=(kind,key,expected=student)=>db.query('select public.gosvt_delete_student_collection_item($1,$2,$3)',[kind,key,expected]);
  const send=(body,token,expected=teacher)=>db.query('select public.gosvt_send_teacher_reply($1,$2,$3,$4) as id',[question,body,token,expected]);
  try{
    await db.exec(source('tests/fixtures/database.sql'));
    for(const file of ['20261116000000_student_learning_state.sql','20261121000100_student_lesson_objectives.sql','20261125000100_student_collection_deletions.sql','20261125000200_per_lesson_objectives.sql','20261125000300_atomic_teacher_question_replies.sql','20261125000400_recreate_student_collection_items.sql','20261125000500_student_platform_state_profile_scope.sql','20261126000100_atomic_student_platform_state_merge.sql']){
      if(file==='20261125000200_per_lesson_objectives.sql'){
        await db.query('insert into public.student_learning_state(student_id,lesson_objectives) values($1,$2)',[student,JSON.stringify({['private-lesson:'+first]:[0,0,'invalid',999],['private-lesson:'+second]:[1]})]);
      }
      await db.exec(source('supabase/migrations/'+file));
    }
    await t.test('Masahati cloud state isolates profiles and authenticated owners',async()=>{
      await as(student);
      await db.query('insert into public.student_platform_state(student_id,profile_id,state) values($1,$2,$3),($1,$4,$5)',[student,'profile_one',{cards:{a:1}},'profile_two',{lab:{b:2}}]);
      assert.equal((await db.query('select count(*)::int as n from public.student_platform_state')).rows[0].n,2);
      await as(other);
      assert.equal((await db.query('select * from public.student_platform_state')).rows.length,0);
      await assert.rejects(
        db.query('insert into public.student_platform_state(student_id,profile_id,state) values($1,$2,$3)',[student,'profile_other',{}]),
        /row-level security/
      );
      await as(student);
      await assert.rejects(
        db.query('insert into public.student_platform_state(student_id,profile_id,state) values($1,$2,$3)',[student,'',{}]),
        /check constraint/
      );
      await assert.rejects(
        db.query('insert into public.student_platform_state(student_id,profile_id,state) values($1,$2,$3)',[student,'profile_array',[]]),
        /check constraint/
      );
      await db.exec('reset role; set role anon;');
      await assert.rejects(db.query('select * from public.student_platform_state'),/permission denied/);
      await db.exec('reset role;');
    });
    await t.test('Masahati cloud state merges independent device edits atomically and enforces ownership',async()=>{
      await as(student);
      const merge=(state)=>db.query(
        'select public.gosvt_merge_student_platform_state($1,$2,$3::jsonb) as state',
        [student,'account-default',JSON.stringify(state)]
      );
      await merge({cards:{deckA:{seen:1}},lab:{experimentA:{done:true}},act:{'2026-11-26':1},u:10});
      await merge({cards:{deckB:{seen:2}},lab:{experimentB:{done:false}},act:{'2026-11-26':2},u:11});
      const saved=(await db.query(
        "select state from public.student_platform_state where student_id=$1 and profile_id='account-default'",
        [student]
      )).rows[0].state;
      assert.deepEqual(saved.cards,{deckA:{seen:1},deckB:{seen:2}});
      assert.deepEqual(saved.lab,{experimentA:{done:true},experimentB:{done:false}});
      assert.equal(saved.act['2026-11-26'],2);
      const activity=Object.fromEntries(Array.from({length:121},(_,i)=>{
        const day=new Date(Date.UTC(2025,0,1+i)).toISOString().slice(0,10);
        return [day,i];
      }));
      await merge({act:activity});
      const bounded=(await db.query(
        "select state->'act' as act from public.student_platform_state where student_id=$1 and profile_id='account-default'",
        [student]
      )).rows[0].act;
      assert.equal(Object.keys(bounded).length,120);
      assert.equal(Object.hasOwn(bounded,'2025-01-01'),false);
      assert.equal(bounded['2026-11-26'],2);
      await merge({cards:{},lab:{},atlas:{},cardsTotal:0,_resetAt:20,u:20});
      await merge({cards:{staleDeck:{seen:true}},lab:{staleExperiment:{done:true}},u:19});
      const afterStale=(await db.query(
        "select state from public.student_platform_state where student_id=$1 and profile_id='account-default'",
        [student]
      )).rows[0].state;
      assert.deepEqual(afterStale.cards,{});
      assert.deepEqual(afterStale.lab,{});
      await merge({cards:{freshDeck:{seen:true}},_resetAt:20,u:21});
      const afterFresh=(await db.query(
        "select state from public.student_platform_state where student_id=$1 and profile_id='account-default'",
        [student]
      )).rows[0].state;
      assert.deepEqual(afterFresh.cards,{freshDeck:{seen:true}});
      await as(other);
      await assert.rejects(
        db.query('select public.gosvt_merge_student_platform_state($1,$2,$3::jsonb)',[student,'account-default','{}']),
        /session_changed/
      );
      await db.exec('reset role; set role anon;');
      await assert.rejects(
        db.query('select public.gosvt_merge_student_platform_state($1,$2,$3::jsonb)',[student,'account-default','{}']),
        /permission denied/
      );
      await db.exec('reset role;');
    });
    await t.test('legacy objective backfill keeps valid indices without altering the old JSON',async()=>{
      const rows=(await db.query('select checked_indices from public.student_lesson_objectives order by lesson_id')).rows;
      assert.deepEqual(rows.map(row=>row.checked_indices),[[0],[1]]);
      const old=(await db.query('select lesson_objectives from public.student_learning_state')).rows[0].lesson_objectives;
      assert(old['private-lesson:'+first].includes('invalid'));
    });
    await t.test('deletion is idempotent and a stale upsert cannot resurrect a note',async()=>{
      await as(student);
      await db.query('insert into public.student_notes(student_id,content_key,note) values ($1,$2,$3)',[student,'note-1','Old note']);
      await remove('notes','note-1');await remove('notes','note-1');
      await db.query('insert into public.student_notes(student_id,content_key,note) values ($1,$2,$3) on conflict(student_id,content_key) do update set note=excluded.note',[student,'note-1','Stale copy']);
      assert.equal((await db.query('select * from public.student_notes')).rows.length,0);
      assert.equal((await db.query('select * from public.student_collection_tombstones')).rows.length,1);
    });
    await t.test('a deletion before first upload blocks a delayed planner upload',async()=>{
      await as(student);await remove('studyPlan','plan-1');
      await db.query('insert into public.student_study_plan(student_id,item_key,title) values($1,$2,$3)',[student,'plan-1','Delayed task']);
      assert.equal((await db.query('select * from public.student_study_plan')).rows.length,0);
    });
    await t.test('a tombstoned note key cannot be reused even with a future client timestamp',async()=>{
      await as(student);
      await remove('notes','note-retired');
      const futureTime=Number((await db.query("select extract(epoch from now() + interval '365 days') * 1000 as ms")).rows[0].ms);
      const attempted={id:'note-retired',title:'Restored backup',body:'must remain deleted',createdAt:futureTime,updatedAt:futureTime};
      const result=await db.query(
        'select public.gosvt_upsert_student_collection_item($1,$2,$3,$4::jsonb) as saved',
        ['notes','note-retired',student,JSON.stringify(attempted)]
      );
      assert.equal(result.rows[0].saved,false);
      assert.equal((await db.query("select * from public.student_notes where content_key='note-retired'")).rows.length,0);
      assert.equal((await db.query("select * from public.student_collection_tombstones where item_key='note-retired'")).rows.length,1);
    });
    await t.test('a tombstoned planner key cannot be reused even with a future client timestamp',async()=>{
      await as(student);
      await remove('studyPlan','plan-retired');
      const futureTime=Number((await db.query("select extract(epoch from now() + interval '365 days') * 1000 as ms")).rows[0].ms);
      const attempted={id:'plan-retired',title:'Restored backup',date:'2026-12-01',duration:30,completed:false,createdAt:futureTime,updatedAt:futureTime};
      const result=await db.query('select public.gosvt_upsert_student_collection_item($1,$2,$3,$4::jsonb) as saved',
        ['studyPlan','plan-retired',student,JSON.stringify(attempted)]);
      assert.equal(result.rows[0].saved,false);
      assert.equal((await db.query("select * from public.student_study_plan where item_key='plan-retired'")).rows.length,0);
      assert.equal((await db.query("select * from public.student_collection_tombstones where item_key='plan-retired'")).rows.length,1);
    });
    await t.test('a genuinely recreated note and planner item use fresh keys after deletion',async()=>{
      await as(student);
      await remove('notes','note-retired');
      await remove('studyPlan','plan-retired');
      const now=Date.now();
      const note={id:'note-recreated',title:'New note',body:'Created again intentionally',createdAt:now,updatedAt:now};
      const plan={id:'plan-recreated',title:'New task',date:'2026-12-01',duration:30,completed:false,createdAt:now,updatedAt:now};
      const noteResult=await db.query(
        'select public.gosvt_upsert_student_collection_item($1,$2,$3,$4::jsonb) as saved',
        ['notes',note.id,student,JSON.stringify(note)]
      );
      const planResult=await db.query(
        'select public.gosvt_upsert_student_collection_item($1,$2,$3,$4::jsonb) as saved',
        ['studyPlan',plan.id,student,JSON.stringify(plan)]
      );
      assert.equal(noteResult.rows[0].saved,true);
      assert.equal(planResult.rows[0].saved,true);
      assert.equal((await db.query("select count(*)::int as n from public.student_notes where content_key='note-recreated'")).rows[0].n,1);
      assert.equal((await db.query("select count(*)::int as n from public.student_study_plan where item_key='plan-recreated'")).rows[0].n,1);
      assert.equal((await db.query("select count(*)::int as n from public.student_collection_tombstones where item_key in ('note-retired','plan-retired')")).rows[0].n,2);
    });
    await t.test('a queued deletion is rejected when the expected identity has changed',async()=>{
      await as(other);await assert.rejects(remove('notes','note-1',student),/session_changed/);
      assert.equal((await db.query('select * from public.student_collection_tombstones')).rows.length,0);
    });
    await t.test('RLS keeps deletion markers and objective rows owner-scoped',async()=>{
      await as(other);
      assert.equal((await db.query('select * from public.student_collection_tombstones')).rows.length,0);
      assert.equal((await db.query('select * from public.student_lesson_objectives')).rows.length,0);
      await assert.rejects(db.query('insert into public.student_lesson_objectives(student_id,lesson_id) values($1,$2)',[student,second]),/row-level security/);
      await assert.rejects(db.query('delete from public.student_collection_tombstones'),/permission denied/);
    });
    await t.test('saving a second lesson preserves the first lesson objectives',async()=>{
      await as(student);
      await db.query('insert into public.student_lesson_objectives(student_id,lesson_id,checked_indices) values($1,$2,$3) on conflict(student_id,lesson_id) do update set checked_indices=excluded.checked_indices',[student,second,[1,2]]);
      const rows=(await db.query('select lesson_id,checked_indices from public.student_lesson_objectives order by lesson_id')).rows;
      assert.deepEqual(rows.map(row=>row.checked_indices),[[0],[1,2]]);
    });

    await t.test('lesson objectives are limited to published lessons and student accounts',async()=>{
      await as(student);
      await db.query('insert into public.student_lesson_objectives(student_id,lesson_id,checked_indices) values($1,$2,$3) on conflict(student_id,lesson_id) do update set checked_indices=excluded.checked_indices',[student,first,[3]]);
      const unpublished='10000000-0000-0000-0000-000000000003';
      await assert.rejects(
        db.query('insert into public.student_lesson_objectives(student_id,lesson_id,checked_indices) values($1,$2,$3)',[student,unpublished,[0]]),
        /row-level security/
      );
      await as(teacher);
      await assert.rejects(
        db.query('insert into public.student_lesson_objectives(student_id,lesson_id,checked_indices) values($1,$2,$3)',[teacher,first,[0]]),
        /row-level security/
      );
    });
    await t.test('reply retries save one message and do not replay an old status',async()=>{
      await as(teacher);
      const a=await send('A helpful reply','fixture-reply-token'),b=await send('A helpful reply','fixture-reply-token');
      assert.equal(a.rows[0].id,b.rows[0].id);
      await db.exec('reset role;');
      assert.equal((await db.query('select count(*)::int as n from public.teacher_question_messages')).rows[0].n,1);
      assert.equal((await db.query('select status from public.teacher_questions')).rows[0].status,'answered');
      await db.query("update public.teacher_questions set status='new'");
      await as(teacher);await send('A helpful reply','fixture-reply-token');await db.exec('reset role;');
      assert.equal((await db.query('select status from public.teacher_questions')).rows[0].status,'new');
    });
    await t.test('a status-update failure rolls back the inserted reply',async()=>{
      await db.exec("reset role; create function fixture_status_failure() returns trigger language plpgsql as $$ begin raise exception 'fixture status failure'; end $$; create trigger fixture_status_failure before update on public.teacher_questions for each row execute function fixture_status_failure();");
      await as(teacher);await assert.rejects(send('Another reply','rollback-token'),/fixture status failure/);
      await db.exec('reset role;');
      assert.equal((await db.query("select count(*)::int as n from public.teacher_question_messages where client_message_id='rollback-token'")).rows[0].n,0);
      await db.exec('drop trigger fixture_status_failure on public.teacher_questions;');
    });
    await t.test('reusing a reply token with a different payload is rejected',async()=>{
      await as(teacher);
      await send('Original payload','payload-bound-token');
      await assert.rejects(send('Changed payload','payload-bound-token'),/reply_token_already_used/);
      await db.exec('reset role;');
      assert.equal((await db.query("select count(*)::int as n from public.teacher_question_messages where client_message_id='payload-bound-token'")).rows[0].n,1);
    });
    await t.test('a student reply reopens the question status',async()=>{
      await db.exec("reset role; update public.teacher_questions set status='answered';");
      await as(student);
      await db.query('select public.gosvt_send_teacher_reply($1,$2,$3,$4)',[question,'Student follow-up','student-followup-token',student]);
      await db.exec('reset role;');
      assert.equal((await db.query('select status from public.teacher_questions')).rows[0].status,'new');
    });
    await t.test('reply RPC checks both the current identity and question authorization',async()=>{
      await as(teacher);await assert.rejects(send('Fixture','stale-session',student),/session_changed/);
      await as(other);await assert.rejects(send('Fixture','unrelated-token',other),/not_authorized/);
    });
    await t.test('anonymous callers do not receive RPC execution rights',async()=>{
      await db.exec('reset role; set role anon;');
      await assert.rejects(send('Fixture','anonymous-token'),/permission denied/);
    });
    await t.test('account deletion cascades without recreating a tombstone for a removed user',async()=>{
      const disposable='00000000-0000-0000-0000-000000000004';
      await db.exec('reset role;');await db.query('insert into auth.users values($1)',[disposable]);
      await db.query("insert into public.profiles(id,role) values($1,'student')",[disposable]);
      await db.query('insert into public.student_notes(student_id,content_key,note) values($1,$2,$3)',[disposable,'live-note','Fixture']);
      await db.query('delete from auth.users where id=$1',[disposable]);
      assert.equal((await db.query('select * from public.student_notes where student_id=$1',[disposable])).rows.length,0);
      assert.equal((await db.query('select * from public.student_collection_tombstones where student_id=$1',[disposable])).rows.length,0);
    });
  }finally{await db.close();}
});


test('Masahati migration upgrades a legacy student_id-only table without losing state',async()=>{
  const db=new PGlite();
  try{
    await db.exec(`
      create schema auth;
      create role anon;
      create role authenticated;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
      $$;
      grant usage on schema auth, public to authenticated;
      grant execute on function auth.uid() to authenticated;
      insert into auth.users values
        ('00000000-0000-0000-0000-000000000001'),
        ('00000000-0000-0000-0000-000000000002');
      -- Simulate the earlier one-row-per-account table. It has no profile_id
      -- and intentionally lacks an FK so the migration must add that guard.
      create table public.student_platform_state(
        student_id uuid primary key,
        state jsonb not null default '{}'::jsonb,
        updated_at timestamptz not null default now()
      );
      insert into public.student_platform_state(student_id,state)
      values('00000000-0000-0000-0000-000000000001','{"progress":{"lesson-1":true}}'::jsonb);
    `);
    await db.exec(source('supabase/migrations/20261125000500_student_platform_state_profile_scope.sql'));
    const saved=(await db.query(
      "select profile_id,state from public.student_platform_state where student_id=$1",
      ['00000000-0000-0000-0000-000000000001']
    )).rows[0];
    assert.equal(saved.profile_id,'default');
    assert.deepEqual(saved.state,{progress:{'lesson-1':true}});
    const primaryKey=(await db.query(`
      select array_agg(a.attname order by k.ordinality) as columns
      from pg_constraint c
      cross join lateral unnest(c.conkey) with ordinality k(attnum,ordinality)
      join pg_attribute a on a.attrelid=c.conrelid and a.attnum=k.attnum
      where c.conrelid='public.student_platform_state'::regclass and c.contype='p'
      group by c.oid
    `)).rows[0];
    assert.deepEqual(primaryKey.columns,['student_id','profile_id']);
    assert.equal((await db.query(`
      select count(*)::int as n from pg_constraint
      where conrelid='public.student_platform_state'::regclass
        and contype='f' and confrelid='auth.users'::regclass
    `)).rows[0].n,1);
    assert.equal((await db.query(`
      select column_default from information_schema.columns
      where table_schema='public' and table_name='student_platform_state'
        and column_name='profile_id'
    `)).rows[0].column_default,null);
    await db.exec("select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false); set role authenticated;");
    await db.query(
      "insert into public.student_platform_state(student_id,profile_id,state) values($1,$2,$3)",
      ['00000000-0000-0000-0000-000000000001','account-default',{synced:true}]
    );
    assert.equal((await db.query('select count(*)::int as n from public.student_platform_state')).rows[0].n,2);
    await db.exec("reset role; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false); set role authenticated;");
    assert.equal((await db.query('select * from public.student_platform_state')).rows.length,0);
  }finally{
    await db.close();
  }
});


test('paid tutoring migration enforces approval, private proofs, payment confirmation and capacity',async t=>{
  const db=new PGlite();
  const student='00000000-0000-0000-0000-000000000001';
  const other='00000000-0000-0000-0000-000000000002';
  const teacher='00000000-0000-0000-0000-000000000003';
  const admin='00000000-0000-0000-0000-000000000004';
  const as=async id=>{await db.exec('reset role;');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec('set role authenticated;');};
  let fixture;
  try{
    await db.exec(source('tests/fixtures/database.sql'));
    await db.exec(`
      create role service_role bypassrls;
      create schema storage;
      create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
      create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text not null,name text not null);
      alter table storage.objects enable row level security;
      create function storage.foldername(name text) returns text[] language sql immutable as $$
        select (string_to_array(name,'/'))[1:2];
      $$;
      grant usage on schema storage to authenticated;
      grant insert,select on storage.objects to authenticated;
      create table public.student_academic_profiles(student_id uuid primary key references public.profiles(id),study_level text not null,study_track text not null);
      alter table public.student_academic_profiles enable row level security;
      create policy academic_self on public.student_academic_profiles for select to authenticated using(student_id=auth.uid());
      grant select on public.student_academic_profiles to authenticated;
    `);
    await db.query('insert into auth.users values($1)',[admin]);
    await db.query("insert into public.profiles(id,role) values($1,'admin')",[admin]);
    await db.query("insert into public.student_academic_profiles(student_id,study_level,study_track) values($1,'2BAC','2BACSVT'),($2,'2BAC','2BACSVT')",[student,other]);
    await db.exec(source('supabase/migrations/20261207000400_paid_tutoring_platform.sql'));
    await t.test('admin publishes an offer and students can only request manager review',async()=>{
      await as(admin);
      const subject=(await db.query("select id from public.tutoring_subjects where slug='svt'")).rows[0].id;
      const course=(await db.query(`insert into public.tutoring_courses(subject_id,teacher_id,teacher_label,title,study_level,study_track,delivery_mode,session_count,session_duration_minutes,capacity,price_amount,status)
        values($1,$2,'أستاذ SVT','دعم SVT 2BAC','2BAC','2BACSVT','group',4,60,1,200,'published') returning id`,[subject,teacher])).rows[0].id;
      await db.query("insert into public.tutoring_compensation_rules(teacher_id,course_id,compensation_type,percentage) values($1,$2,'percentage',80)",[teacher,course]);
      await as(student);
      const enrollment=(await db.query("insert into public.tutoring_enrollments(course_id,student_id,status) values($1,$2,'pending_review') returning id",[course,student])).rows[0].id;
      assert.equal((await db.query("select status from public.tutoring_enrollments where id=$1",[enrollment])).rows[0].status,'pending_review');
      assert.equal((await db.query("update public.tutoring_enrollments set status='awaiting_payment' where id=$1 returning id",[enrollment])).rows.length,0);
      await as(other);
      const second=(await db.query("insert into public.tutoring_enrollments(course_id,student_id,status) values($1,$2,'pending_review') returning id",[course,other])).rows[0].id;
      await as(admin);
      await db.query("update public.tutoring_enrollments set status='awaiting_payment',reviewed_by=$1,reviewed_at=now() where id=$2",[admin,enrollment]);
      await assert.rejects(db.query("update public.tutoring_enrollments set status='awaiting_payment',reviewed_by=$1 where id=$2",[admin,second]),/tutoring_course_capacity_reached/);
      fixture={course,enrollment,second};
    });
    await t.test('manual payment proof is private and only an admin can activate an enrollment',async()=>{
      const {enrollment}=fixture;
      await as(student);
      const proof=student+'/'+enrollment+'/proof.pdf';
      await db.query("insert into storage.objects(bucket_id,name) values('tutoring-payment-proofs',$1)",[proof]);
      const payment=(await db.query(`insert into public.tutoring_payments(enrollment_id,student_id,payment_method,amount,currency,status,payment_reference,proof_path)
        values($1,$2,'manual',200,'MAD','pending_review','BANK-REF-01',$3) returning id`,[enrollment,student,proof])).rows[0].id;
      assert.equal((await db.query("update public.tutoring_payments set status='paid' where id=$1 returning id",[payment])).rows.length,0);
      await as(other);
      assert.equal((await db.query("select * from public.tutoring_payments")).rows.length,0);
      assert.equal((await db.query("select * from storage.objects")).rows.length,0);
      await as(admin);
      await db.query("update public.tutoring_payments set status='paid',verified_by=$1,verified_at=now() where id=$2",[admin,payment]);
      assert.equal((await db.query("select status from public.tutoring_enrollments where id=$1",[enrollment])).rows[0].status,'active');
      assert.equal((await db.query("select count(*)::int as n from storage.objects")).rows[0].n,1);
    });
  }finally{await db.close();}
});


test('paid tutoring LiveKit session link references a real course and is indexed',async()=>{
  const db=new PGlite();
  try{
    await db.exec(`
      create table public.tutoring_courses(id uuid primary key);
      create table public.live_sessions(id uuid primary key,starts_at timestamptz not null);
    `);
    await db.exec(source('supabase/migrations/20261207000500_tutoring_course_live_sessions.sql'));
    const course='50000000-0000-0000-0000-000000000001';
    await db.query('insert into public.tutoring_courses(id) values($1)',[course]);
    await db.query('insert into public.live_sessions(id,starts_at,tutoring_course_id) values($1,now(),$2)',[
      '60000000-0000-0000-0000-000000000001',course
    ]);
    await assert.rejects(
      db.query('insert into public.live_sessions(id,starts_at,tutoring_course_id) values($1,now(),$2)',[
        '60000000-0000-0000-0000-000000000002','50000000-0000-0000-0000-000000000099'
      ]),
      /foreign key constraint/
    );
    const indexes=(await db.query("select indexname from pg_indexes where schemaname='public' and tablename='live_sessions'")).rows.map(x=>x.indexname);
    assert.ok(indexes.includes('live_sessions_tutoring_course_idx'));
  }finally{await db.close();}
});


test('paid tutoring attendance and feedback enforce course, teacher and student ownership',async()=>{
  const db=new PGlite();
  const teacher='70000000-0000-0000-0000-000000000001';
  const student='70000000-0000-0000-0000-000000000002';
  const stranger='70000000-0000-0000-0000-000000000003';
  const course='71000000-0000-0000-0000-000000000001';
  const session='72000000-0000-0000-0000-000000000001';
  const as=async id=>{
    await db.exec('reset role;');
    await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
    await db.exec('set role authenticated;');
  };
  try{
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role;
      create schema auth;
      create function auth.uid() returns uuid language sql stable
        as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      create table public.profiles(id uuid primary key);
      create table public.tutoring_courses(id uuid primary key,teacher_id uuid not null);
      create table public.live_sessions(id uuid primary key,tutoring_course_id uuid,status text);
      create table public.tutoring_enrollments(course_id uuid,student_id uuid,status text);
      create function public.gosvt_tutoring_is_admin() returns boolean
        language sql stable as $$ select false $$;
    `);
    await db.exec(source('supabase/migrations/20261207000600_tutoring_attendance_reviews.sql'));
    await db.query('insert into public.profiles(id) values($1),($2),($3)',[teacher,student,stranger]);
    await db.query('insert into public.tutoring_courses(id,teacher_id) values($1,$2)',[course,teacher]);
    await db.query('insert into public.live_sessions(id,tutoring_course_id,status) values($1,$2,$3)',[session,course,'ended']);
    await db.query('insert into public.tutoring_enrollments(course_id,student_id,status) values($1,$2,$3)',[course,student,'active']);

    await as(teacher);
    assert.equal((await db.query('select public.gosvt_tutoring_can_mark_attendance($1,$2,$3) as ok',[session,course,student])).rows[0].ok,true);
    await db.query(`insert into public.tutoring_session_attendance
      (session_id,course_id,student_id,attendance_status,marked_by)
      values($1,$2,$3,'present',$4)`,[session,course,student,teacher]);
    assert.equal((await db.query('select count(*)::int as n from public.tutoring_session_attendance')).rows[0].n,1);

    await as(student);
    assert.equal((await db.query('select count(*)::int as n from public.tutoring_session_attendance')).rows[0].n,1);
    assert.equal((await db.query('select public.gosvt_tutoring_can_review_session($1,$2,$3) as ok',[session,course,student])).rows[0].ok,true);
    await db.query(`insert into public.tutoring_session_reviews(session_id,course_id,student_id,rating,comment)
      values($1,$2,$3,5,'Clear explanation')`,[session,course,student]);
    await assert.rejects(
      db.query(`insert into public.tutoring_session_reviews(session_id,course_id,student_id,rating)
        values($1,$2,$3,4)`,[session,course,student]),
      /unique constraint/
    );

    await as(stranger);
    assert.equal((await db.query('select count(*)::int as n from public.tutoring_session_attendance')).rows[0].n,0);
    assert.equal((await db.query('select count(*)::int as n from public.tutoring_session_reviews')).rows[0].n,0);
    await assert.rejects(
      db.query(`insert into public.tutoring_session_reviews(session_id,course_id,student_id,rating)
        values($1,$2,$3,5)`,[session,course,stranger]),
      /row-level security/
    );
  }finally{await db.close();}
});


test('tutoring teacher settlements are visible to their teacher and writable only by an administrator',async()=>{
  const db=new PGlite();
  const admin='81000000-0000-0000-0000-000000000001';
  const teacher='81000000-0000-0000-0000-000000000002';
  const other='81000000-0000-0000-0000-000000000003';
  const course='82000000-0000-0000-0000-000000000001';
  const as=async id=>{
    await db.exec('reset role;');
    await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
    await db.exec('set role authenticated;');
  };
  try{
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role;
      create schema auth;
      create function auth.uid() returns uuid language sql stable
        as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      create table public.profiles(id uuid primary key,role text not null);
      create table public.tutoring_courses(id uuid primary key,teacher_id uuid not null);
      grant select on public.profiles,public.tutoring_courses to authenticated;
      create function public.gosvt_tutoring_is_admin() returns boolean
        language sql stable security definer set search_path=pg_catalog,public
        as $$ select exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='admin') $$;
    `);
    await db.exec(source('supabase/migrations/20261207000700_tutoring_teacher_settlements.sql'));
    await db.query('insert into public.profiles(id,role) values($1,$2),($3,$4),($5,$6)',[admin,'admin',teacher,'teacher',other,'teacher']);
    await db.query('insert into public.tutoring_courses(id,teacher_id) values($1,$2)',[course,teacher]);
    await as(admin);
    const created=await db.query(`insert into public.tutoring_teacher_settlements
      (teacher_id,course_id,period_start,period_end,amount_due,amount_paid,status,created_by)
      values($1,$2,'2026-12-01','2026-12-31',1200,0,'pending',$3) returning id`,[teacher,course,admin]);
    const settlement=created.rows[0].id;
    await as(teacher);
    assert.equal((await db.query('select count(*)::int as n from public.tutoring_teacher_settlements')).rows[0].n,1);
    await db.query("update public.tutoring_teacher_settlements set amount_paid=1200,status='paid',payment_method='cash',paid_at=now() where id=$1",[settlement]);
    assert.equal(String((await db.query('select amount_paid from public.tutoring_teacher_settlements where id=$1',[settlement])).rows[0].amount_paid),'0.00');
    await as(other);
    assert.equal((await db.query('select count(*)::int as n from public.tutoring_teacher_settlements')).rows[0].n,0);
    await assert.rejects(
      db.query(`insert into public.tutoring_teacher_settlements
        (teacher_id,period_start,period_end,amount_due,created_by)
        values($1,'2026-12-01','2026-12-31',500,$2)`,[teacher,other]),
      /row-level security/
    );
    await as(admin);
    await db.query("update public.tutoring_teacher_settlements set amount_paid=1200,status='paid',payment_method='bank_transfer',paid_at=now() where id=$1",[settlement]);
    assert.equal((await db.query('select status from public.tutoring_teacher_settlements where id=$1',[settlement])).rows[0].status,'paid');
    await assert.rejects(
      db.query(`insert into public.tutoring_teacher_settlements
        (teacher_id,course_id,period_start,period_end,amount_due,created_by)
        values($1,$2,'2026-12-01','2026-12-31',500,$3)`,[other,course,admin]),
      /row-level security/
    );
  }finally{await db.close();}
});


test('paid tutoring course resources enforce teacher ownership and active enrollment access',async()=>{
  const db=new PGlite();
  const admin='91000000-0000-0000-0000-000000000001';
  const teacher='91000000-0000-0000-0000-000000000002';
  const student='91000000-0000-0000-0000-000000000003';
  const other='91000000-0000-0000-0000-000000000004';
  const course='92000000-0000-0000-0000-000000000001';
  const resource='93000000-0000-0000-0000-000000000001';
  const as=async id=>{
    await db.exec('reset role;');
    await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
    await db.exec('set role authenticated;');
  };
  try{
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role;
      create schema auth;
      create function auth.uid() returns uuid language sql stable
        as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      create schema storage;
      create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
      create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text not null,name text not null);
      alter table storage.objects enable row level security;
      create function storage.foldername(p text) returns text[] language sql immutable
        as $$ select (string_to_array(p,'/'))[1:2] $$;
      create table public.profiles(id uuid primary key,role text not null);
      create table public.tutoring_courses(id uuid primary key,teacher_id uuid not null,status text not null default 'published');
      create table public.tutoring_enrollments(course_id uuid not null,student_id uuid not null,status text not null);
      alter table public.tutoring_courses enable row level security;
      alter table public.tutoring_enrollments enable row level security;
      create policy fixture_enrollment_read on public.tutoring_enrollments
        for select to authenticated using (student_id = auth.uid() or public.gosvt_tutoring_is_admin());
      grant select on public.profiles,public.tutoring_courses,public.tutoring_enrollments to authenticated;
      grant usage on schema storage to authenticated;
      grant select,insert,delete on storage.objects to authenticated;
      create function public.gosvt_tutoring_is_admin() returns boolean
        language sql stable security definer set search_path=pg_catalog,public
        as $$ select exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='admin') $$;
    `);
    await db.exec(source('supabase/migrations/20261207000800_tutoring_course_resources.sql'));
    await db.query('insert into public.profiles(id,role) values($1,$2),($3,$4),($5,$6),($7,$8)',[admin,'admin',teacher,'teacher',student,'student',other,'student']);
    await db.query('insert into public.tutoring_courses(id,teacher_id) values($1,$2)',[course,teacher]);
    await db.query("insert into public.tutoring_enrollments(course_id,student_id,status) values($1,$2,'active')",[course,student]);
    await as(teacher);
    await db.query(`insert into public.tutoring_course_resources
      (id,course_id,title,resource_type,file_path,file_name,mime_type,file_size_bytes,is_published,created_by)
      values($1,$2,'ملخص الدرس','file',$3,'lesson.pdf','application/pdf',1024,true,$4)`,
      [resource,course,course+'/'+resource+'/lesson.pdf',teacher]);
    await db.query('insert into storage.objects(bucket_id,name) values($1,$2)',['tutoring-course-resources',course+'/'+resource+'/lesson.pdf']);
    await assert.rejects(
      db.query(`insert into public.tutoring_course_resources(course_id,title,resource_type,external_url,created_by)
        values($1,'مورد غير مصرح','link','https://example.org',$2)`,[course,other]),
      /row-level security/
    );
    await as(student);
    assert.equal((await db.query('select count(*)::int as n from public.tutoring_course_resources')).rows[0].n,1);
    assert.equal((await db.query('select count(*)::int as n from storage.objects')).rows[0].n,1);
    await db.query("update public.tutoring_course_resources set is_published=false where id=$1",[resource]);
    assert.equal((await db.query('select count(*)::int as n from public.tutoring_course_resources')).rows[0].n,1);
    await as(other);
    assert.equal((await db.query('select count(*)::int as n from public.tutoring_course_resources')).rows[0].n,0);
    assert.equal((await db.query('select count(*)::int as n from storage.objects')).rows[0].n,0);
    await as(admin);
    await db.query("update public.tutoring_course_resources set is_published=false where id=$1",[resource]);
    assert.equal((await db.query('select is_published from public.tutoring_course_resources where id=$1',[resource])).rows[0].is_published,false);
  }finally{await db.close();}
});
