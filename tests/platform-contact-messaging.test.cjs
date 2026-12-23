const test=require('node:test');
const assert=require('node:assert/strict');
const {PGlite}=require('@electric-sql/pglite');
const {source}=require('./helpers.cjs');
const ids={
 owner:'00000000-0000-0000-0000-000000000001',manager:'00000000-0000-0000-0000-000000000002',
 reader:'00000000-0000-0000-0000-000000000003',student:'00000000-0000-0000-0000-000000000004',
 teacherA:'00000000-0000-0000-0000-000000000005',teacherB:'00000000-0000-0000-0000-000000000006',
 guardian:'00000000-0000-0000-0000-000000000007',schoolAdmin:'00000000-0000-0000-0000-000000000008',
 inactive:'00000000-0000-0000-0000-000000000009',suspended:'00000000-0000-0000-0000-000000000010',
 schoolA:'10000000-0000-0000-0000-000000000001',schoolB:'10000000-0000-0000-0000-000000000002',
 suspendedSchool:'10000000-0000-0000-0000-000000000003'
};
const fixture=[
 'create schema auth;','create schema gosvt_governance_private;','create role anon;','create role authenticated;',
 'grant usage on schema auth,public,gosvt_governance_private to authenticated;',
 'create table auth.users(id uuid primary key);',
 "create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;",
 'grant execute on function auth.uid() to authenticated;',
 'create table public.profiles(id uuid primary key,role text not null,display_name text);',
 "create table public.platform_staff_roles(user_id uuid primary key references public.profiles(id),permissions text[] not null default '{}',is_active boolean not null default true,granted_by uuid not null references public.profiles(id),granted_at timestamptz not null default now(),revoked_at timestamptz,constraint platform_staff_roles_permissions_valid check(permissions <@ array['chat.review','audit.read','platform.overview','schools.read','schools.manage','communications.send']::text[] and array_position(permissions,null) is null),constraint platform_staff_roles_revocation_consistent check((is_active and revoked_at is null) or (not is_active and revoked_at is not null)));",
 'create table public.platform_governance_audit(id bigint generated always as identity primary key,actor_id uuid,action text not null,target_type text not null,target_id text,reason text,metadata jsonb not null default \'{}\'::jsonb,created_at timestamptz not null default now());',
 "create table public.virtual_schools(id uuid primary key,slug text not null,name text not null default 'School',status text not null check(status in ('draft','active','suspended','archived')));",
 "create table public.school_memberships(id uuid primary key default gen_random_uuid(),school_id uuid not null references public.virtual_schools(id),user_id uuid not null references public.profiles(id),role text not null,status text not null default 'active');",
 "create function gosvt_governance_private.platform_owner() returns boolean language sql stable security definer set search_path=pg_catalog,public as $$ select exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='admin') $$;",
 "create function gosvt_governance_private.platform_has_permission(p_permission text) returns boolean language sql stable security definer set search_path=pg_catalog,public,gosvt_governance_private as $$ select gosvt_governance_private.platform_owner() or exists(select 1 from public.platform_staff_roles r where r.user_id=auth.uid() and r.is_active and p_permission=any(r.permissions)) $$;",
 "create function gosvt_governance_private.platform_audit_append(p_action text,p_target_type text,p_target_id text,p_reason text,p_metadata jsonb default '{}'::jsonb) returns bigint language plpgsql security definer set search_path=pg_catalog,public as $$ declare v_id bigint; begin insert into public.platform_governance_audit(actor_id,action,target_type,target_id,reason,metadata) values(auth.uid(),p_action,p_target_type,p_target_id,btrim(p_reason),coalesce(p_metadata,'{}'::jsonb)) returning id into v_id; return v_id; end $$;",
 "insert into public.profiles(id,role,display_name) values ('"+ids.owner+"','admin','Owner'),('"+ids.manager+"','teacher','Manager'),('"+ids.reader+"','teacher','Reader'),('"+ids.student+"','student','Student'),('"+ids.teacherA+"','teacher','Teacher A'),('"+ids.teacherB+"','teacher','Teacher B'),('"+ids.guardian+"','guardian','Guardian'),('"+ids.schoolAdmin+"','school_admin','School Admin'),('"+ids.inactive+"','student','Inactive'),('"+ids.suspended+"','student','Suspended');",
 "insert into auth.users(id) select id from public.profiles;",
 "insert into public.virtual_schools(id,slug,status) values ('"+ids.schoolA+"','school-a','active'),('"+ids.schoolB+"','school-b','active'),('"+ids.suspendedSchool+"','school-suspended','suspended');",
 "insert into public.platform_staff_roles(user_id,permissions,granted_by) values ('"+ids.manager+"',array['schools.read']::text[],'"+ids.owner+"'),('"+ids.reader+"',array['schools.read']::text[],'"+ids.owner+"');",
 "insert into public.school_memberships(school_id,user_id,role,status) values ('"+ids.schoolA+"','"+ids.student+"','student','active'),('"+ids.schoolB+"','"+ids.student+"','student','active'),('"+ids.schoolA+"','"+ids.teacherA+"','teacher','active'),('"+ids.schoolB+"','"+ids.teacherB+"','teacher','active'),('"+ids.schoolA+"','"+ids.guardian+"','guardian','active'),('"+ids.schoolA+"','"+ids.schoolAdmin+"','school_admin','active'),('"+ids.schoolA+"','"+ids.inactive+"','student','suspended'),('"+ids.suspendedSchool+"','"+ids.suspended+"','student','active');"
].join('\n');
test('platform private messaging creates isolated threads, supports replies and enforces participant access',async()=>{
 const db=new PGlite();const as=async id=>{await db.exec('reset role;');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec('set role authenticated;');};const admin=async()=>db.exec('reset role;');
 try{
  await db.exec(fixture);
  await db.exec("update public.virtual_schools set name=case slug when 'school-a' then 'School A' when 'school-b' then 'School B' when 'school-suspended' then 'Suspended School' else name end");
  let base=source('supabase/migrations/20261223200300_platform_announcement_center.sql');
  const a=base.indexOf('-- Supabase Realtime is optional'),b=base.indexOf('comment on table public.platform_announcements',a);
  base=base.slice(0,a)+base.slice(b);await db.exec(base);
  await db.exec(source('supabase/migrations/20261223200500_platform_direct_messaging.sql'));
  let notificationMigration=source('supabase/migrations/20261223200600_platform_contact_notifications.sql');
  const publicationStart=notificationMigration.indexOf('-- Add only the user\'s own notification event table to the existing publication.');
  const publicationEnd=notificationMigration.indexOf('\n\ncomment on table public.platform_contact_notifications',publicationStart);
  if(publicationStart>=0&&publicationEnd>publicationStart)notificationMigration=notificationMigration.slice(0,publicationStart)+notificationMigration.slice(publicationEnd);
  await db.exec(notificationMigration);
  await as(ids.owner);
  await db.query('select public.gosvt_platform_set_manager($1,$2,true,$3)',[ids.manager,['schools.read','communications.send'],'Grant direct communication authority to delegated platform manager']);
  await as(ids.manager);
  // Prepare the oversized fixture with the privileged test connection, not as an authenticated school member.
  await admin();
  // An oversized audience must be rejected before any thread or message writes.
  await db.query(`
   insert into public.profiles(id,role,display_name)
   select ('20000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid,'student','Bulk student '||n
   from generate_series(1,5001) n
  `);
  await db.query(`
   insert into auth.users(id)
   select id from public.profiles
   where id::text like '20000000-0000-0000-0000-%'
  `);
  await db.query(`
   insert into public.school_memberships(school_id,user_id,role,status)
   select $1,id,'student','active' from public.profiles
   where id::text like '20000000-0000-0000-0000-%'
  `,[ids.schoolA]);
  await assert.rejects(
   db.query('select * from public.gosvt_platform_contact_send_to_roles($1,$2,$3,$4,$5,$6,$7,$8)',[
    'تواصل إداري','Contact administratif','Platform contact','رسالة عربية','Message en français','English message',
    ['student'],'Oversized audience must be rejected before fan-out'
   ]),
   /platform_contact_audience_too_large/
  );
  await admin();
  assert.equal((await db.query('select count(*)::int n from public.platform_contact_threads')).rows[0].n,0);
  assert.equal((await db.query('select count(*)::int n from public.platform_contact_messages')).rows[0].n,0);
  await db.query("delete from public.school_memberships where user_id::text like '20000000-0000-0000-0000-%'");
  await db.query("delete from auth.users where id::text like '20000000-0000-0000-0000-%'");
  await db.query("delete from public.profiles where id::text like '20000000-0000-0000-0000-%'");
  await as(ids.manager);
  const sent=(await db.query('select * from public.gosvt_platform_contact_send_to_roles($1,$2,$3,$4,$5,$6,$7,$8)',[
   'تواصل إداري','Contact administratif','Platform contact','رسالة عربية','Message en français','English message',
   ['student','teacher','guardian','school_admin'],'Official direct contact for school community follow-up'
  ])).rows[0];
  assert.equal(sent.recipient_count,5,'deduplicates students who belong to multiple active schools');
  assert.equal(sent.threads_updated,5);
  const managerThreads=(await db.query('select * from public.gosvt_platform_contact_list_threads(50,0)')).rows;
  assert.equal(managerThreads.length,5);
  await admin();
  assert.equal((await db.query('select count(*)::int n from public.platform_contact_notifications')).rows[0].n,5,'one private notification is created per recipient message');
  await as(ids.manager);
  assert(managerThreads.every(x=>x.last_body_en==='English message'));
  const studentThread=managerThreads.find(x=>x.counterpart_id===ids.student);
  assert(studentThread);
  await as(ids.student);
  const mine=(await db.query('select * from public.gosvt_platform_contact_list_threads(50,0)')).rows;
  assert.equal(mine.length,1);
  assert.equal(mine[0].counterpart_id,ids.manager);
  assert.equal(mine[0].subject_fr,'Contact administratif');
  const ownNotifications=(await db.query('select * from public.platform_contact_notifications')).rows;
  assert.equal(ownNotifications.length,1,'recipient can see only their own message notification');
  assert.equal(ownNotifications[0].action_url,'/platform-messages.html?thread='+mine[0].thread_id);
  assert.match(ownNotifications[0].message_en,/Open the messaging centre/);
  const messages=(await db.query('select * from public.gosvt_platform_contact_list_messages($1,100)',[mine[0].thread_id])).rows;
  assert.equal(messages.length,1);
  assert.equal(messages[0].body_ar,'رسالة عربية');
  await assert.rejects(db.query('select * from public.gosvt_platform_contact_list_messages($1,100)',[managerThreads.find(x=>x.counterpart_id===ids.teacherA).thread_id]),/platform_contact_thread_not_found_or_forbidden/);
  await assert.rejects(db.query('select * from public.platform_contact_threads'),/permission denied/);
  await db.query('select public.gosvt_platform_contact_reply($1,$2,$3,$4)',[mine[0].thread_id,'رد عربي','Réponse','Reply']);
  await admin();
  assert.equal((await db.query('select count(*)::int n from public.platform_contact_notifications')).rows[0].n,6,'recipient reply creates a private manager notification');
  await as(ids.student);
  await as(ids.manager);
  const afterReply=(await db.query('select * from public.gosvt_platform_contact_list_threads(50,0)')).rows.find(x=>x.counterpart_id===ids.student);
  assert.equal(Number(afterReply.unread_count),1);
  const replyRows=(await db.query('select * from public.gosvt_platform_contact_list_messages($1,100)',[afterReply.thread_id])).rows;
  assert.equal(replyRows[0].body_en,'Reply');
  assert.equal((await db.query('select public.gosvt_platform_contact_mark_read($1) as n',[afterReply.thread_id])).rows[0].n,1);
  const read=(await db.query('select * from public.gosvt_platform_contact_list_threads(50,0)')).rows.find(x=>x.counterpart_id===ids.student);
  assert.equal(Number(read.unread_count),0);
  const cleared=(await db.query('select read_at from public.platform_contact_notifications where user_id=$1',[ids.manager])).rows;
  assert(cleared.length===1&&cleared[0].read_at,'opening and marking the thread read clears its notification event');
  await admin();
  assert.equal((await db.query("select count(*)::int n from public.platform_governance_audit where action='platform.contact_campaign_sent'")).rows[0].n,1);
  const meta=(await db.query("select metadata from public.platform_governance_audit where action='platform.contact_campaign_sent'")).rows[0].metadata;
  assert.equal(meta.recipient_count,5);assert.deepEqual(meta.languages,['ar','fr','en']);
  await as(ids.owner);
  await db.query('select public.gosvt_platform_set_manager($1,$2,false,$3)',[ids.manager,['schools.read','communications.send'],'Revoke direct communication authority after test review']);
  await as(ids.manager);
  assert.equal((await db.query('select * from public.gosvt_platform_contact_list_threads(50,0)')).rows.length,0,'revoked manager cannot access manager-side threads');
  await as(ids.student);
  assert.equal((await db.query('select * from public.gosvt_platform_contact_list_messages($1,100)',[mine[0].thread_id])).rows.length,2,'recipient retains access to their own thread after manager revocation');
  await assert.rejects(db.query('select public.gosvt_platform_contact_reply($1,$2,$3,$4)',[mine[0].thread_id,'رسالة','Message','Message']),/platform_contact_thread_not_found_or_forbidden/,'revoked manager threads remain readable but cannot accept orphaned replies');
 }finally{await db.close();}
});
test('platform direct messaging migration has no direct client table grants and caps all RPCs',()=>{
 const sql=source('supabase/migrations/20261223200500_platform_direct_messaging.sql');
 assert.match(sql,/alter table public\.platform_contact_threads enable row level security/i);
 assert.match(sql,/alter table public\.platform_contact_messages enable row level security/i);
 assert.match(sql,/revoke all on public\.platform_contact_threads from public,anon,authenticated/i);
 assert.match(sql,/revoke all on public\.platform_contact_messages from public,anon,authenticated/i);
 assert.match(sql,/platform_has_permission\('communications\.send'\)/);
 assert.match(sql,/platform_contact_audience_too_large/);
 assert.ok(sql.indexOf("if v_recipients>5000") < sql.indexOf("with recipients as"),"audience cap must be checked before fan-out writes");
 assert.match(sql,/limit v_limit/i);
 assert.match(sql,/platform\.contact_campaign_sent/);
 for(const fn of ['send_to_roles','list_threads','list_messages','mark_read','reply'])assert.match(sql,new RegExp('revoke all on function public\\.gosvt_platform_contact_'+fn+'\\('));
});


test('contact notification migration limits rows to their owner and avoids exposing message bodies',()=>{
 const sql=source('supabase/migrations/20261223200600_platform_contact_notifications.sql');
 assert.match(sql,/alter table public\.platform_contact_notifications enable row level security/i);
 assert.match(sql,/using\s*\(user_id=\(select auth\.uid\(\)\)\)/i);
 assert.match(sql,/revoke all on public\.platform_contact_notifications from public,anon,authenticated/i);
 assert.match(sql,/grant select on public\.platform_contact_notifications to authenticated/i);
 assert.match(sql,/after insert on public\.platform_contact_messages/i);
 assert.match(sql,/unique references public\.platform_contact_messages\(id\)/i);
 assert.match(sql,/message bodies are never included/i);
 assert.match(sql,/platform_contact_notifications n set read_at=now\(\)/i);
});

test('opening a private thread clears its unread counter immediately and ignores stale responses after switching threads',()=>{
 const html=source('platform-messages.html');
 assert.match(html,/async function loadMessages\(\)\{if\(!activeId\)return;const threadId=activeId;/);
 assert.match(html,/p_thread_id:threadId,p_limit:100/);
 assert.match(html,/if\(activeId!==threadId\)return/);
 assert.match(html,/const \{error:readError\}=await db\.rpc\('gosvt_platform_contact_mark_read',\{p_thread_id:threadId\}\);if\(readError\)throw readError/);
 assert.match(html,/threads=threads\.map\(t=>t\.thread_id===threadId\?\{\.\.\.t,unread_count:0\}:t\);showThreadList\(\)/);
});


test('institution-scoped messaging isolates each school and preserves global threads',async()=>{
 const db=new PGlite();
 const as=async id=>{await db.exec('reset role;');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec('set role authenticated;');};
 const admin=async()=>db.exec('reset role;');
 try{
  await db.exec(fixture);
  await db.exec("update public.virtual_schools set name=case slug when 'school-a' then 'School A' when 'school-b' then 'School B' when 'school-suspended' then 'Suspended School' else name end");
  let base=source('supabase/migrations/20261223200300_platform_announcement_center.sql');
  const a=base.indexOf('-- Supabase Realtime is optional'),b=base.indexOf('comment on table public.platform_announcements',a);
  base=base.slice(0,a)+base.slice(b);await db.exec(base);
  await db.exec(source('supabase/migrations/20261223200500_platform_direct_messaging.sql'));
  let notification=source('supabase/migrations/20261223200600_platform_contact_notifications.sql');
  const ps=notification.indexOf("-- Add only the user's own notification event table to the existing publication.");
  const pe=notification.indexOf('\n\ncomment on table public.platform_contact_notifications',ps);
  if(ps>=0&&pe>ps)notification=notification.slice(0,ps)+notification.slice(pe);
  await db.exec(notification);
  await db.exec(source('supabase/migrations/20261223200700_platform_school_scoped_messaging.sql'));
  await as(ids.owner);
  await db.query('select public.gosvt_platform_set_manager($1,$2,true,$3)',[
   ids.manager,['schools.read','communications.send'],'Grant scoped institution messaging'
  ]);
  await as(ids.manager);
  const send=async(school,roles=['student'])=>db.query(
   'select * from public.gosvt_platform_contact_send_to_school($1,$2,$3,$4,$5,$6,$7,$8,$9)',
   [school,'مراسلة المؤسسة','Message établissement','Institution message','رسالة عربية','Message français','English message',roles,'Institution-specific official communication']
  );
  const global=await db.query(
   'select * from public.gosvt_platform_contact_send_to_roles($1,$2,$3,$4,$5,$6,$7,$8)',
   ['مراسلة عامة','Message général','Global message','عام','Général','Global',['student'],'Platform-wide official communication']
  );
  assert.equal(global.rows[0].recipient_count,1);
  await admin();
  const globalRow=(await db.query('select id,school_id from public.platform_contact_threads where manager_id=$1 and recipient_id=$2',[ids.manager,ids.student])).rows[0];
  await as(ids.manager);
  assert.equal(globalRow.school_id,null,'legacy/global scope remains NULL');
  const schoolAResult=await send(ids.schoolA);
  const schoolBResult=await send(ids.schoolB);
  assert.equal(schoolAResult.rows[0].recipient_count,1);
  assert.equal(schoolBResult.rows[0].recipient_count,1);
  await admin();
  const scoped=(await db.query('select id,school_id from public.platform_contact_threads where manager_id=$1 and recipient_id=$2 and school_id is not null order by school_id',[ids.manager,ids.student])).rows;
  await as(ids.manager);
  assert.equal(scoped.length,2,'one recipient has separate threads for the two institutions');
  assert.notEqual(scoped[0].id,scoped[1].id);
  assert.deepEqual(scoped.map(x=>x.school_id).sort(),[ids.schoolA,ids.schoolB].sort());
  const onlyA=await send(ids.schoolA,['teacher']);
  assert.equal(onlyA.rows[0].recipient_count,1,'only the teacher who is an active member of school A is selected');
  await admin();
  assert.equal((await db.query('select count(*)::int n from public.platform_contact_threads where manager_id=$1 and recipient_id=$2 and school_id=$3',[ids.manager,ids.teacherB,ids.schoolA])).rows[0].n,0,'a member of school B is never included in school A messaging');
  await as(ids.manager);
  await assert.rejects(send(ids.suspendedSchool),/platform_contact_school_not_active/);
  const choices=(await db.query('select * from public.gosvt_platform_contact_list_active_schools(null,100,0)')).rows;
  assert.equal(choices.length,2,'only active schools are selectable');
  assert(choices.every(x=>[ids.schoolA,ids.schoolB].includes(x.school_id)));
  const managerThreads=(await db.query('select * from public.gosvt_platform_contact_list_threads_v2(50,0)')).rows;
  assert.equal(managerThreads.filter(x=>x.counterpart_id===ids.student).length,3,'global and school A/B threads remain distinguishable');
  assert(managerThreads.some(x=>x.thread_id===globalRow.id&&x.school_id===null));
  assert(managerThreads.some(x=>x.school_id===ids.schoolA&&x.school_name==='School A'),JSON.stringify(managerThreads.map(x=>({school_id:x.school_id,school_name:x.school_name}))));
  assert(managerThreads.some(x=>x.school_id===ids.schoolB&&x.school_name==='School B'),JSON.stringify(managerThreads.map(x=>({school_id:x.school_id,school_name:x.school_name}))));
  await as(ids.student);
  const recipientThreads=(await db.query('select * from public.gosvt_platform_contact_list_threads_v2(50,0)')).rows;
  assert.equal(recipientThreads.length,3,'recipient sees only their own global and school-specific threads');
  assert.deepEqual(recipientThreads.map(x=>x.school_id).sort(),[null,ids.schoolA,ids.schoolB].sort());
  await assert.rejects(db.query('select * from public.platform_contact_threads'),/permission denied/);
  await db.exec('reset role;');
  assert.equal((await db.query('select count(*)::int n from public.platform_contact_notifications')).rows[0].n,4,'each scoped or global message creates one private notification');
 }finally{await db.close();}
});

test('institution-scoped messaging rejects oversized audiences before any thread or message writes',async()=>{
 const db=new PGlite();
 const as=async id=>{await db.exec('reset role;');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec('set role authenticated;');};
 const admin=async()=>db.exec('reset role;');
 try{
  await db.exec(fixture);
  let base=source('supabase/migrations/20261223200300_platform_announcement_center.sql');
  const a=base.indexOf('-- Supabase Realtime is optional'),b=base.indexOf('comment on table public.platform_announcements',a);
  base=base.slice(0,a)+base.slice(b);await db.exec(base);
  await db.exec(source('supabase/migrations/20261223200500_platform_direct_messaging.sql'));
  let notification=source('supabase/migrations/20261223200600_platform_contact_notifications.sql');
  const ps=notification.indexOf("-- Add only the user's own notification event table to the existing publication.");
  const pe=notification.indexOf('\n\ncomment on table public.platform_contact_notifications',ps);
  if(ps>=0&&pe>ps)notification=notification.slice(0,ps)+notification.slice(pe);
  await db.exec(notification);
  await db.exec(source('supabase/migrations/20261223200700_platform_school_scoped_messaging.sql'));
  await as(ids.owner);
  await db.query('select public.gosvt_platform_set_manager($1,$2,true,$3)',[
   ids.manager,['schools.read','communications.send'],'Grant scoped institution messaging'
  ]);
  await admin();
  await db.query(`
   insert into public.profiles(id,role,display_name)
   select ('20000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid,'student','Bulk institution member '||n
   from generate_series(1,5001) n
  `);
  await db.query(`
   insert into auth.users(id)
   select id from public.profiles where id::text like '20000000-0000-0000-0000-%'
  `);
  await db.query(`
   insert into public.school_memberships(school_id,user_id,role,status)
   select $1,id,'student','active' from public.profiles
   where id::text like '20000000-0000-0000-0000-%'
  `,[ids.schoolA]);
  const beforeThreads=(await db.query('select count(*)::int n from public.platform_contact_threads')).rows[0].n;
  const beforeMessages=(await db.query('select count(*)::int n from public.platform_contact_messages')).rows[0].n;
  await as(ids.manager);
  await assert.rejects(db.query(
   'select * from public.gosvt_platform_contact_send_to_school($1,$2,$3,$4,$5,$6,$7,$8,$9)',
   [ids.schoolA,'مراسلة المؤسسة','Message établissement','Institution message','رسالة','Message','Message',['student'],'Reject oversized school audience before writes']
  ),/platform_contact_audience_too_large/);
  await admin();
  assert.equal((await db.query('select count(*)::int n from public.platform_contact_threads')).rows[0].n,beforeThreads);
  assert.equal((await db.query('select count(*)::int n from public.platform_contact_messages')).rows[0].n,beforeMessages);
 }finally{await db.close();}
});


test('institution-scoped messaging migration keeps legacy RPCs and gates every new endpoint',()=>{
 const sql=source('supabase/migrations/20261223200700_platform_school_scoped_messaging.sql');
 assert.match(sql,/add column if not exists school_id uuid references public\.virtual_schools\(id\)/i);
 assert.match(sql,/where school_id is null/i);
 assert.match(sql,/where school_id is not null/i);
 assert.match(sql,/on conflict\(manager_id,recipient_id\) where school_id is null do update/i);
 assert.match(sql,/platform_contact_audience_too_large/);
 assert.ok(sql.indexOf('if v_recipients>5000')<sql.indexOf('with recipients as'),'school audience ceiling must precede fan-out writes');
 assert.match(sql,/gosvt_platform_contact_list_active_schools/);
 assert.match(sql,/gosvt_platform_contact_send_to_school/);
 assert.match(sql,/gosvt_platform_contact_list_threads_v2/);
 assert.match(sql,/revoke all on function public\.gosvt_platform_contact_list_active_schools\(text,integer,integer\) from public,anon/i);
 assert.match(sql,/revoke all on function public\.gosvt_platform_contact_send_to_school\(uuid,text,text,text,text,text,text,text\[\],text\) from public,anon/i);
 assert.match(sql,/revoke all on function public\.gosvt_platform_contact_list_threads_v2\(integer,integer\) from public,anon/i);
 const html=source('platform-messages.html');
 assert.match(html,/id="school-scope"/);
 assert.match(html,/gosvt_platform_contact_list_active_schools/);
 assert.match(html,/gosvt_platform_contact_list_threads_v2/);
 assert.match(html,/gosvt_platform_contact_send_to_school/);
});
