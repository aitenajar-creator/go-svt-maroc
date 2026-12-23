const test=require('node:test');
const assert=require('node:assert/strict');
const {PGlite}=require('@electric-sql/pglite');
const {source}=require('./helpers.cjs');

const ids={
 owner:'00000000-0000-0000-0000-000000000001',
 manager:'00000000-0000-0000-0000-000000000002',
 reader:'00000000-0000-0000-0000-000000000003',
 student:'00000000-0000-0000-0000-000000000004',
 teacherA:'00000000-0000-0000-0000-000000000005',
 teacherB:'00000000-0000-0000-0000-000000000006',
 guardian:'00000000-0000-0000-0000-000000000007',
 schoolAdmin:'00000000-0000-0000-0000-000000000008',
 finance:'00000000-0000-0000-0000-000000000009',
 inactiveStudent:'00000000-0000-0000-0000-000000000010',
 suspendedStudent:'00000000-0000-0000-0000-000000000011',
 schoolA:'10000000-0000-0000-0000-000000000001',
 schoolB:'10000000-0000-0000-0000-000000000002',
 suspendedSchool:'10000000-0000-0000-0000-000000000003'
};

const fixture=[
 'create schema auth;',
 'create schema gosvt_governance_private;',
 'create role anon;',
 'create role authenticated;',
 'grant usage on schema auth, public, gosvt_governance_private to authenticated;',
 "create table auth.users(id uuid primary key);",
 "create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;",
 'grant execute on function auth.uid() to authenticated;',
 'create table public.profiles(id uuid primary key,role text not null);',
 "create table public.platform_staff_roles(user_id uuid primary key references public.profiles(id),permissions text[] not null default '{}',is_active boolean not null default true,granted_by uuid not null references public.profiles(id),granted_at timestamptz not null default now(),revoked_at timestamptz,constraint platform_staff_roles_permissions_valid check(permissions <@ array['chat.review','audit.read','platform.overview','schools.read','schools.manage','communications.send']::text[] and array_position(permissions,null) is null),constraint platform_staff_roles_revocation_consistent check((is_active and revoked_at is null) or (not is_active and revoked_at is not null)));",
 'create table public.platform_governance_audit(id bigint generated always as identity primary key,actor_id uuid,action text not null,target_type text not null,target_id text,reason text,metadata jsonb not null default \'{}\'::jsonb,created_at timestamptz not null default now());',
 "create table public.virtual_schools(id uuid primary key,slug text not null,status text not null check(status in ('draft','active','suspended','archived')));",
 "create table public.school_memberships(id uuid primary key default gen_random_uuid(),school_id uuid not null references public.virtual_schools(id),user_id uuid not null references public.profiles(id),role text not null,status text not null default 'active');",
 "create function gosvt_governance_private.platform_owner() returns boolean language sql stable security definer set search_path=pg_catalog,public as $$ select exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='admin') $$;",
 "create function gosvt_governance_private.platform_has_permission(p_permission text) returns boolean language sql stable security definer set search_path=pg_catalog,public,gosvt_governance_private as $$ select gosvt_governance_private.platform_owner() or exists(select 1 from public.platform_staff_roles r where r.user_id=auth.uid() and r.is_active and p_permission=any(r.permissions)) $$;",
 "create function gosvt_governance_private.platform_audit_append(p_action text,p_target_type text,p_target_id text,p_reason text,p_metadata jsonb default '{}'::jsonb) returns bigint language plpgsql security definer set search_path=pg_catalog,public as $$ declare v_id bigint; begin insert into public.platform_governance_audit(actor_id,action,target_type,target_id,reason,metadata) values(auth.uid(),p_action,p_target_type,p_target_id,p_reason,coalesce(p_metadata,'{}'::jsonb)) returning id into v_id; return v_id; end $$;",
 "insert into public.profiles(id,role) values ('"+ids.owner+"','admin'),('"+ids.manager+"','teacher'),('"+ids.reader+"','teacher'),('"+ids.student+"','student'),('"+ids.teacherA+"','teacher'),('"+ids.teacherB+"','teacher'),('"+ids.guardian+"','guardian'),('"+ids.schoolAdmin+"','school_admin'),('"+ids.finance+"','finance_manager'),('"+ids.inactiveStudent+"','student'),('"+ids.suspendedStudent+"','student');",
 "insert into auth.users(id) select id from public.profiles;",
 "insert into public.virtual_schools(id,slug,status) values ('"+ids.schoolA+"','active-school-a','active'),('"+ids.schoolB+"','active-school-b','active'),('"+ids.suspendedSchool+"','suspended-school','suspended');",
 "insert into public.platform_staff_roles(user_id,permissions,granted_by) values ('"+ids.manager+"',array['schools.read']::text[],'"+ids.owner+"'),('"+ids.reader+"',array['schools.read']::text[],'"+ids.owner+"');",
 "insert into public.school_memberships(school_id,user_id,role,status) values ('"+ids.schoolA+"','"+ids.student+"','student','active'),('"+ids.schoolB+"','"+ids.student+"','student','active'),('"+ids.schoolA+"','"+ids.teacherA+"','teacher','active'),('"+ids.schoolB+"','"+ids.teacherB+"','teacher','active'),('"+ids.schoolA+"','"+ids.guardian+"','guardian','active'),('"+ids.schoolA+"','"+ids.schoolAdmin+"','school_admin','active'),('"+ids.schoolB+"','"+ids.finance+"','finance_manager','active'),('"+ids.schoolA+"','"+ids.inactiveStudent+"','student','suspended'),('"+ids.suspendedSchool+"','"+ids.suspendedStudent+"','student','active');"
].join('\n');

test('platform announcements fan out once per active recipient, preserve translations and enforce private read receipts',async()=>{
 const db=new PGlite();
 const as=async id=>{await db.exec('reset role;');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec('set role authenticated;');};
 const admin=async()=>db.exec('reset role;');
 try{
  await db.exec(fixture);
  let migration=source('supabase/migrations/20261223214413_platform_announcement_center.sql');
  const realtimeStart=migration.indexOf('-- Supabase Realtime is optional');
  const commentStart=migration.indexOf('comment on table public.platform_announcements',realtimeStart);
  assert(realtimeStart>=0&&commentStart>realtimeStart);
  migration=migration.slice(0,realtimeStart)+migration.slice(commentStart);
  await db.exec(migration);

  await as(ids.owner);
  await db.query('select public.gosvt_platform_set_manager($1,$2,true,$3)',[
   ids.manager,['schools.read','communications.send'],'Grant official multilingual communications authority'
  ]);
  await as(ids.manager);
  assert.equal((await db.query("select public.gosvt_platform_has_permission('communications.send') as ok")).rows[0].ok,true);
  const result=(await db.query(
   'select * from public.gosvt_platform_publish_announcement($1,$2,$3,$4,$5,$6,$7,$8)',
   ['إعلان المنصة','رسالة عربية للتجربة','Annonce plateforme','Message français de test','Platform notice','English test message',['student','teacher','guardian','school_admin','finance_manager'],'Documented platform-wide academic information notice']
  )).rows[0];
  assert.equal(result.recipient_count,6);
  await admin();
  const counts=(await db.query('select count(*)::int as n from public.platform_announcement_deliveries where announcement_id=$1',[result.announcement_id])).rows[0];
  assert.equal(counts.n,6);
  const announcement=(await db.query('select title_ar,title_fr,title_en,audience_roles,recipient_count from public.platform_announcements where id=$1',[result.announcement_id])).rows[0];
  assert.equal(announcement.title_ar,'إعلان المنصة');
  assert.equal(announcement.title_fr,'Annonce plateforme');
  assert.equal(announcement.title_en,'Platform notice');
  assert.equal(announcement.recipient_count,6);
  assert.equal((await db.query("select count(*)::int as n from public.platform_governance_audit where action='platform.announcement_published'")).rows[0].n,1);
  const audit=(await db.query("select metadata from public.platform_governance_audit where action='platform.announcement_published'")).rows[0];
  assert.equal(audit.metadata.recipient_count,6);
  assert.deepEqual(audit.metadata.languages,['ar','fr','en']);

  await as(ids.student);
  const mine=(await db.query('select * from public.gosvt_platform_list_my_announcements(15)')).rows;
  assert.equal(mine.length,1);
  assert.equal(mine[0].announcement_id,result.announcement_id);
  assert.equal(mine[0].title_fr,'Annonce plateforme');
  assert.equal(mine[0].body_en,'English test message');
  assert.equal(mine[0].read_at,null);
  assert.equal((await db.query('select count(*)::int as n from public.platform_announcement_deliveries')).rows[0].n,1,'a recipient can read only their own delivery row');
  await assert.rejects(db.query('select * from public.platform_announcements'),/permission denied/);
  await assert.rejects(db.query('update public.platform_announcement_deliveries set read_at=now()'),/permission denied/);
  const marked=(await db.query('select public.gosvt_platform_mark_announcement_read($1) as ok',[mine[0].delivery_id])).rows[0].ok;
  assert.equal(marked,true);
  assert.equal((await db.query('select read_at from public.gosvt_platform_list_my_announcements(15)')).rows[0].read_at!==null,true);

  await as(ids.suspendedStudent);
  assert.equal((await db.query('select * from public.gosvt_platform_list_my_announcements(15)')).rows.length,0);
  await as(ids.reader);
  assert.equal((await db.query('select * from public.gosvt_platform_list_my_announcements(15)')).rows.length,0);
  assert.equal((await db.query('select public.gosvt_platform_mark_announcement_read($1) as ok',[mine[0].delivery_id])).rows[0].ok,false);
  await assert.rejects(
   db.query('select * from public.gosvt_platform_publish_announcement($1,$2,$3,$4,$5,$6,$7,$8)',[
    'إعلان','نص','Annonce','Texte','Notice','Text',['student'],'No communications permission for this account'
   ]),
   /platform_communications_not_authorized/
  );
  await as(ids.manager);
  await assert.rejects(
   db.query('select * from public.gosvt_platform_publish_announcement($1,$2,$3,$4,$5,$6,$7,$8)',[
    'إعلان','نص','Annonce','Texte','Notice','Text',[],'Audience list intentionally empty for validation'
   ]),
   /platform_announcement_audience_invalid/
  );
  await assert.rejects(
   db.query('select * from public.gosvt_platform_publish_announcement($1,$2,$3,$4,$5,$6,$7,$8)',[
    'إعلان','نص','Annonce','Texte','Notice','Text',['student'],'short'
   ]),
   /administrative_reason_required/
  );
 }finally{await db.close();}
});

test('announcement RPCs and delivery tables enforce explicit capabilities and per-user access',()=>{
 const sql=source('supabase/migrations/20261223214413_platform_announcement_center.sql');
 assert.match(sql,/communications\.send/);
 assert.match(sql,/platform_has_permission\('communications\.send'\)/);
 assert.match(sql,/user_id = \(select auth\.uid\(\)\)/);
 assert.match(sql,/grant select on public\.platform_announcement_deliveries to authenticated/i);
 assert.match(sql,/revoke all on public\.platform_announcements from public, anon, authenticated/i);
 assert.match(sql,/revoke all on public\.platform_announcement_deliveries from public, anon, authenticated/i);
 assert.match(sql,/limit v_limit/i);
 assert.match(sql,/platform_announcement_audience_too_large/);
 assert.match(sql,/platform_audit_append[\s\S]*platform\.announcement_published/);
 assert.match(sql,/revoke all on function public\.gosvt_platform_publish_announcement\(text,text,text,text,text,text,text\[\],text\) from public, anon/i);
 assert.match(sql,/grant execute on function public\.gosvt_platform_publish_announcement\(text,text,text,text,text,text,text\[\],text\) to authenticated/i);
});


test('announcement archive exposes aggregate read metrics only and audits authorized access',async()=>{
 const db=new PGlite();
 const as=async id=>{await db.exec('reset role;');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec('set role authenticated;');};
 const admin=async()=>db.exec('reset role;');
 try{
  await db.exec(fixture);
  const migration=source('supabase/migrations/20261223214413_platform_announcement_center.sql');
  const realtimeStart=migration.indexOf('-- Supabase Realtime is optional');
  const commentStart=migration.indexOf('comment on table public.platform_announcements',realtimeStart);
  await db.exec(migration.slice(0,realtimeStart)+migration.slice(commentStart));
  await db.exec(source('supabase/migrations/20261223214416_platform_announcement_archive.sql'));
  await as(ids.owner);
  const published=(await db.query(
   'select * from public.gosvt_platform_publish_announcement($1,$2,$3,$4,$5,$6,$7,$8)',
   ['أرشيف المنصة','محتوى لا يجب أن يظهر في الأرشيف','Archive plateforme','Contenu privé','Platform archive','Private content',['student','teacher'],'Documented archive test announcement']
  )).rows[0];
  await as(ids.student);
  const delivery=(await db.query('select delivery_id from public.gosvt_platform_list_my_announcements(10)')).rows[0];
  await db.query('select public.gosvt_platform_mark_announcement_read($1)',[delivery.delivery_id]);
  await as(ids.manager);
  await assert.rejects(
   db.query('select * from public.gosvt_platform_list_announcements(20,0)'),
   /platform_announcement_archive_not_authorized/
  );
  await as(ids.owner);
  const rows=(await db.query('select * from public.gosvt_platform_list_announcements(20,0)')).rows;
  assert.equal(rows.length,1);
  assert.equal(rows[0].announcement_id,published.announcement_id);
  assert.equal(Number(rows[0].recipient_count),3);
  assert.equal(Number(rows[0].read_count),1);
  assert.equal(Number(rows[0].unread_count),2);
  assert.equal(Number(rows[0].total_count),1);
  assert.equal(rows[0].title_fr,'Archive plateforme');
  assert.equal(Object.hasOwn(rows[0],'body_ar'),false);
  assert.equal(Object.hasOwn(rows[0],'user_id'),false);
  assert.equal(Object.hasOwn(rows[0],'created_by'),false);
  const negativeOffset=(await db.query('select * from public.gosvt_platform_list_announcements(20,-1)')).rows;
  assert.equal(negativeOffset.length,1,'negative offsets are safely normalized to the first page');
  await admin();
  assert.equal((await db.query("select count(*)::int as n from public.platform_governance_audit where action='platform.announcement_archive_viewed'")).rows[0].n,2);
 }finally{await db.close();}
});

test('announcement archive RPC is capability-gated, paginated, audited and metadata-only',()=>{
 const sql=source('supabase/migrations/20261223214416_platform_announcement_archive.sql');
 assert.match(sql,/platform_has_permission\('communications\.send'\)/);
 assert.match(sql,/platform_has_permission\('audit\.read'\)/);
 assert.match(sql,/platform\.announcement_archive_viewed/);
 assert.match(sql,/limit v_limit offset v_offset/i);
 assert.match(sql,/read_count bigint[\s\S]*unread_count bigint/);
 assert.doesNotMatch(sql,/body_ar|body_fr|body_en|user_id|created_by/);
 assert.match(sql,/revoke all on function public\.gosvt_platform_list_announcements\(integer, integer\) from public, anon/i);
});
