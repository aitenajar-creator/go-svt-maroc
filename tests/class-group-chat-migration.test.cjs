const test=require('node:test');
const assert=require('node:assert/strict');
const {PGlite}=require('@electric-sql/pglite');
const {source}=require('./helpers.cjs');

const ids={
  studentA:'00000000-0000-0000-0000-000000000001',
  studentB:'00000000-0000-0000-0000-000000000002',
  teacherA:'00000000-0000-0000-0000-000000000003',
  teacherB:'00000000-0000-0000-0000-000000000004',
  guardian:'00000000-0000-0000-0000-000000000005',
  coordinator:'00000000-0000-0000-0000-000000000006',
  school:'10000000-0000-0000-0000-000000000001',
  classA:'20000000-0000-0000-0000-000000000001',
  classB:'20000000-0000-0000-0000-000000000002',
  classC:'20000000-0000-0000-0000-000000000003'
};

test('class-group chat migration enforces membership, isolation, receipts and private attachments',async()=>{
  const db=new PGlite();
  const as=async id=>{
    await db.exec('reset role;');
    await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
    await db.exec('set role authenticated;');
  };
  const admin=async()=>db.exec('reset role;');
  try{
    await db.exec(source('tests/fixtures/class-group-chat.sql'));
    let migration=source('supabase/migrations/20261222205932_secure_class_chat_groups.sql');
    // PGlite does not emulate Supabase Realtime publications. Keep the migration's
    // publication declaration covered by a source assertion below, and execute
    // the complete database/security portion against PostgreSQL-compatible PGlite.
    const publicationStart=migration.indexOf('-- Enable Postgres Changes for the new messages table');
    const triggerStart=migration.indexOf('create or replace function private.gosvt_touch_chat_group_updated_at()');
    assert(publicationStart>=0&&triggerStart>publicationStart);
    const realtimeBlock=migration.slice(publicationStart,triggerStart);
    assert.match(realtimeBlock,/alter publication supabase_realtime add table public\.chat_group_messages/i);
    migration=migration.slice(0,publicationStart)+migration.slice(triggerStart);
    await db.exec(migration);

    await as(ids.teacherA);
    const first=(await db.query('select (public.create_class_chat_group($1,null)).id as id',[ids.classA])).rows[0].id;
    await as(ids.teacherB);
    const second=(await db.query('select (public.create_class_chat_group($1,null)).id as id',[ids.classB])).rows[0].id;
    assert.notEqual(first,second);

    // Production permits more than one school role for the same user.
    // A finance-manager role must not expand a teacher's class-chat access.
    await as(ids.teacherA);
    assert.equal((await db.query('select private.gosvt_is_chat_group_member($1) as allowed',[second])).rows[0].allowed,false);

    // Coordinators may provision a group for a class without a teacher assignment.
    await as(ids.coordinator);
    const third=(await db.query('select (public.create_class_chat_group($1,null)).id as id',[ids.classC])).rows[0].id;
    assert.equal((await db.query('select private.gosvt_is_chat_group_member($1) as allowed',[third])).rows[0].allowed,true);

    await as(ids.teacherA);
    const again=(await db.query("select (public.create_class_chat_group($1,'Renamed attempt')).id as id",[ids.classA])).rows[0].id;
    assert.equal(again,first);
    await as(ids.studentA);
    await assert.rejects(
      db.query('select public.create_class_chat_group($1,null)',[ids.classB]),
      /Not authorized to create this class group/
    );

    await as(ids.studentA);
    assert.deepEqual((await db.query('select class_id from public.chat_group_conversations order by class_id')).rows,[{class_id:ids.classA}]);
    assert.equal((await db.query('select private.gosvt_is_chat_group_member($1) as allowed',[first])).rows[0].allowed,true);
    assert.equal((await db.query('select private.gosvt_is_chat_group_member($1) as allowed',[second])).rows[0].allowed,false);
    await assert.rejects(
      db.query('select private.gosvt_is_chat_group_member($1,$2)',[first,ids.studentB]),
      /does not exist|function/i
    );

    const message=(await db.query(
      'insert into public.chat_group_messages(group_id,sender_id,body) values($1,$2,$3) returning id',
      [first,ids.studentA,'رسالة تجريبية']
    )).rows[0].id;
    await assert.rejects(
      db.query('insert into public.chat_group_messages(group_id,sender_id,body) values($1,$2,$3)',[second,ids.studentA,'cross class']),
      /row-level security/
    );
    await assert.rejects(
      db.query('insert into public.chat_group_messages(group_id,sender_id,body) values($1,$2,$3)',[first,ids.studentB,'forged sender']),
      /row-level security/
    );

    await assert.rejects(
      db.query('insert into public.chat_group_message_reads(message_id,user_id) values($1,$2)',[message,ids.studentA]),
      /row-level security/
    );
    await as(ids.teacherA);
    await db.query('insert into public.chat_group_message_reads(message_id,user_id) values($1,$2)',[message,ids.teacherA]);
    await as(ids.studentB);
    assert.equal((await db.query('select * from public.chat_group_message_reads')).rows.length,0);
    await assert.rejects(
      db.query('insert into public.chat_group_message_reads(message_id,user_id) values($1,$2)',[message,ids.studentB]),
      /row-level security/
    );

    await as(ids.studentA);
    const ownPath='groups/'+first+'/'+ids.studentA+'/message-file.pdf';
    await db.query('insert into storage.objects(bucket_id,name) values($1,$2)',['chat-attachments',ownPath]);
    await assert.rejects(
      db.query('insert into storage.objects(bucket_id,name) values($1,$2)',['chat-attachments','groups/'+first+'/'+ids.studentB+'/forged.pdf']),
      /row-level security/
    );
    await assert.rejects(
      db.query('insert into storage.objects(bucket_id,name) values($1,$2)',['chat-attachments','groups/not-a-uuid/'+ids.studentA+'/bad.pdf']),
      /row-level security/
    );
    await assert.rejects(
      db.query('insert into storage.objects(bucket_id,name) values($1,$2)',['chat-attachments','groups/'+first+'/'+ids.studentA+'/nested/file.pdf']),
      /row-level security/
    );
    await as(ids.studentB);
    assert.equal((await db.query('select * from storage.objects')).rows.length,0);
    await as(ids.teacherA);
    assert.equal((await db.query('select * from storage.objects')).rows.length,1);
    // DELETE policies hide rows from non-owners, so the statement succeeds
    // with zero affected rows rather than raising a row-level-security error.
    await db.query('delete from storage.objects where bucket_id=$1 and name=$2',['chat-attachments',ownPath]);
    await as(ids.studentA);
    assert.equal((await db.query('select * from storage.objects')).rows.length,1);
    await db.query('delete from storage.objects where bucket_id=$1 and name=$2',['chat-attachments',ownPath]);
    assert.equal((await db.query('select * from storage.objects')).rows.length,0);

    await as(ids.guardian);
    assert.equal((await db.query('select * from public.chat_group_conversations')).rows.length,0);

    await admin();
    await db.query("update public.school_class_members set status='transferred' where class_id=$1 and student_id=$2",[ids.classA,ids.studentA]);
    await as(ids.studentA);
    assert.equal((await db.query('select * from public.chat_group_conversations')).rows.length,0);
    assert.equal((await db.query('select private.gosvt_is_chat_group_member($1) as allowed',[first])).rows[0].allowed,false);
    await assert.rejects(
      db.query('insert into public.chat_group_messages(group_id,sender_id,body) values($1,$2,$3)',[first,ids.studentA,'after leaving']),
      /row-level security/
    );

    await admin();
    await db.query("update public.school_classes set status='archived' where id=$1",[ids.classB]);
    await as(ids.teacherB);
    assert.equal((await db.query('select * from public.chat_group_conversations')).rows.length,0);

    await admin();
    await db.query("update public.virtual_schools set status='suspended' where id=$1",[ids.school]);
    await as(ids.teacherA);
    assert.equal((await db.query('select * from public.chat_group_conversations')).rows.length,0);
    await assert.rejects(
      db.query('select public.create_class_chat_group($1,null)',[ids.classA]),
      /Class not found or inactive/
    );
  }finally{
    await db.close();
  }
});

test('the migration uses a caller-bound membership helper and isolates group storage paths',()=>{
  const sql=source('supabase/migrations/20261222205932_secure_class_chat_groups.sql');
  assert.match(sql,/create or replace function private\.gosvt_is_chat_group_member\(\s*p_group_id uuid\s*\) returns boolean/i);
  assert.match(sql,/and sm\.user_id = auth\.uid\(\)/i);
  assert.doesNotMatch(sql,/gosvt_is_chat_group_member\([^)]*,\s*(?:auth\.uid\(\)|p_user_id)/i);
  assert.match(sql,/cardinality\(storage\.foldername\(name\)\) = 3/i);
  assert.match(sql,/\(storage\.foldername\(name\)\)\[3\] = auth\.uid\(\)::text/i);
  assert.match(sql,/alter publication supabase_realtime add table public\.chat_group_messages/i);
});
