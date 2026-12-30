const test=require('node:test');
const assert=require('node:assert/strict');
const {PGlite}=require('@electric-sql/pglite');
const {source}=require('./helpers.cjs');

const ids={
 owner:'00000000-0000-0000-0000-000000000001',
 admin:'00000000-0000-0000-0000-000000000002',
 finance:'00000000-0000-0000-0000-000000000003',
 student:'00000000-0000-0000-0000-000000000004',
 director:'00000000-0000-0000-0000-000000000005',
 school:'10000000-0000-0000-0000-000000000001',
 otherSchool:'10000000-0000-0000-0000-000000000002'
};

test('school finance ledger enforces role scope, audited creation and owner/admin-only voiding',async()=>{
 const db=new PGlite();
 const as=async id=>{
  await db.exec('reset role;');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
  await db.exec('set role authenticated;');
 };
 try{
  await db.exec(`
   create role authenticated;
   create role anon;
   create role service_role;
   create schema auth;
   create schema private;
   create or replace function auth.uid() returns uuid language sql stable as
   $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
   create table public.profiles(id uuid primary key);
   create table public.virtual_schools(id uuid primary key,status text not null);
   create table public.school_memberships(
    id uuid primary key default gen_random_uuid(),school_id uuid not null references public.virtual_schools(id),
    user_id uuid not null references public.profiles(id),role text not null,status text not null
   );
   insert into public.profiles values
    ('${ids.owner}'),('${ids.admin}'),('${ids.finance}'),('${ids.student}'),('${ids.director}');
   insert into public.virtual_schools values('${ids.school}','active'),('${ids.otherSchool}','active');
   insert into public.school_memberships(school_id,user_id,role,status) values
    ('${ids.school}','${ids.owner}','school_owner','active'),
    ('${ids.school}','${ids.admin}','school_admin','active'),
    ('${ids.school}','${ids.finance}','finance_manager','active'),
    ('${ids.school}','${ids.student}','student','active'),
    ('${ids.school}','${ids.director}','academic_director','active');
   grant usage on schema public,auth to authenticated;
  `);
  await db.exec(source('supabase/migrations/20261223214445_school_finance_ledger.sql'));

  await as(ids.finance);
  const created=await db.query(
   "select public.gosvt_school_finance_create_entry($1,'income','رسوم التسجيل',1250,'bank_transfer','2026-12-01','دفعة الفصل الأول','INV-001') as result",
   [ids.school]
  );
  const entryId=created.rows[0].result.id;
  assert.equal(created.rows[0].result.status,'recorded');
  await assert.rejects(
   db.query("select public.gosvt_school_finance_create_entry($1,'income','رسوم',0,'cash','2026-12-01','','')",[ids.school]),
   /invalid_financial_entry/
  );
  await assert.rejects(
   db.query("select public.gosvt_school_finance_create_entry($1,null,'رسوم',10,'cash','2026-12-01','','')",[ids.school]),
   /invalid_financial_entry/
  );
  await assert.rejects(
   db.query("select * from public.gosvt_school_finance_list_entries($1,null,null,null,null,0)",[ids.school]),
   /invalid_finance_filter/
  );
  const summary=await db.query("select public.gosvt_school_finance_summary($1,null,null) as result",[ids.school]);
  assert.equal(summary.rows[0].result.income,1250);
  assert.equal(summary.rows[0].result.expenses,0);
  assert.equal(summary.rows[0].result.balance,1250);
  const listed=await db.query("select * from public.gosvt_school_finance_list_entries($1,null,null,null,50,0)",[ids.school]);
  assert.equal(listed.rows.length,1);
  assert.equal(listed.rows[0].id,entryId);
  await assert.rejects(
   db.query("select public.gosvt_school_finance_summary($1,null,null)",[ids.otherSchool]),
   /school_finance_not_authorized/
  );
  await assert.rejects(
   db.query("select public.gosvt_school_finance_create_entry($1,'expense','لوازم',20,'cash','2026-12-02','','')",[ids.otherSchool]),
   /school_finance_not_authorized/
  );
  await assert.rejects(
   db.query("select * from public.school_financial_entries"),
   /permission denied/
  );
  await assert.rejects(
   db.query("select public.gosvt_school_finance_void_entry($1,$2,'تصحيح سجل مالي خاطئ')",[ids.school,entryId]),
   /school_finance_void_not_authorized/
  );

  await as(ids.student);
  await assert.rejects(
   db.query("select * from public.gosvt_school_finance_list_entries($1,null,null,null,50,0)",[ids.school]),
   /school_finance_not_authorized/
  );
  await as(ids.director);
  await assert.rejects(
   db.query("select public.gosvt_school_finance_summary($1,null,null)",[ids.school]),
   /school_finance_not_authorized/
  );
  await as(ids.owner);
  const voided=await db.query(
   "select public.gosvt_school_finance_void_entry($1,$2,'تصحيح قيد مالي مكرر') as result",
   [ids.school,entryId]
  );
  assert.equal(voided.rows[0].result.status,'voided');
  const afterVoid=await db.query("select public.gosvt_school_finance_summary($1,null,null) as result",[ids.school]);
  assert.equal(afterVoid.rows[0].result.income,0);
  assert.equal(afterVoid.rows[0].result.entries_count,0);
  await assert.rejects(
   db.query("select public.gosvt_school_finance_void_entry($1,$2,'محاولة إلغاء ثانية')",[ids.school,entryId]),
   /financial_entry_already_voided/
  );
  await db.exec('reset role;');
  const audit=(await db.query("select action,reason from public.school_financial_audit_events order by created_at,id")).rows;
  assert.deepEqual(audit.map(x=>x.action),['created','voided']);
  assert.equal(audit[1].reason,'تصحيح قيد مالي مكرر');
  await assert.rejects(db.query('delete from public.virtual_schools where id=$1',[ids.school]),/violates foreign key constraint/,'school deletion must not cascade away financial or audit history');
  await assert.rejects(db.query("update public.school_financial_audit_events set reason='tampered'"),/school_financial_audit_is_append_only/);
  await assert.rejects(db.query("delete from public.school_financial_audit_events"),/school_financial_audit_is_append_only/);
 }finally{await db.close();}
});

test('finance migration keeps ledger tables inaccessible directly and exposes only authenticated RPCs',async()=>{
 const migration=source('supabase/migrations/20261223214445_school_finance_ledger.sql');
 assert.equal((migration.match(/references public\.virtual_schools\(id\) on delete restrict/g)||[]).length,2,'financial and audit history must prevent hard school deletion');
 const db=new PGlite();
 try{
  await db.exec(`
   create role authenticated; create role anon; create role service_role;
   create schema auth; create schema private;
   create or replace function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
   create table public.profiles(id uuid primary key);
   create table public.virtual_schools(id uuid primary key,status text not null);
   create table public.school_memberships(id uuid primary key,school_id uuid,user_id uuid,role text,status text);
   grant usage on schema public,auth to authenticated;
  `);
  await db.exec(source('supabase/migrations/20261223214445_school_finance_ledger.sql'));
  const grants=await db.query(`
   select has_table_privilege('authenticated','public.school_financial_entries','SELECT') as entry_read,
          has_table_privilege('authenticated','public.school_financial_entries','INSERT') as entry_insert,
          has_table_privilege('authenticated','public.school_financial_entries','UPDATE') as entry_update,
          has_table_privilege('authenticated','public.school_financial_entries','DELETE') as entry_delete,
          has_table_privilege('authenticated','public.school_financial_audit_events','SELECT') as audit_read,
          has_function_privilege('authenticated','public.gosvt_school_finance_summary(uuid,date,date)','EXECUTE') as summary_exec,
          has_function_privilege('anon','public.gosvt_school_finance_summary(uuid,date,date)','EXECUTE') as anon_summary_exec
  `);
  assert.deepEqual(grants.rows[0],{entry_read:false,entry_insert:false,entry_update:false,entry_delete:false,audit_read:false,summary_exec:true,anon_summary_exec:false});
 }finally{await db.close();}
});

test('school finance workspace uses audited RPCs, hides itself from unrelated roles and avoids direct ledger access',()=>{
 const page=source('school-finance.html');
 const script=source('school-finance.js');
 const app=source('mobile-app.html');
 assert.match(page,/id="finance-workspace"/);
 assert.match(page,/id="entry-form"/);
 assert.match(page,/id="export-csv"/);
 assert.match(page,/school-finance\.js\?v=20261230-audit-dialog-v1/);
 assert.match(page,/audit-reason-dialog\.js\?v=20261230-audit-dialog-v2/);
 const dialogInPage=page.indexOf('audit-reason-dialog.js');
 const scriptInPage=page.indexOf('school-finance.js');
 assert.ok(dialogInPage>0&&dialogInPage<scriptInPage);
 assert.match(app,/if\(canAccessFinance\)/);
 assert.match(app,/currentCanAccessFinance=canAccessFinance/);
 assert.match(app,/roleTiles\(currentRoleSet,currentCanAccessFinance\)/);
 assert.match(app,/const canAccessFinance=membershipRoles\.some\(x=>\['school_owner','school_admin','finance_manager'\]\.includes\(x\)\)/);
 assert.match(app,/school-finance\.html/);
 const language=source('language-system.js');
 assert.match(language,/document\.dispatchEvent\(new CustomEvent\(['"]gosvt:languagechange['"]/,'the shared language runtime must publish the event consumed by the finance page');
 assert.match(script,/function renderSummary\(\)[\s\S]*?money\(summaryData\?\.income\)[\s\S]*?renderSummary\(\)/,'summary values must be re-rendered from cached data when the language changes');
 const languageListener=script.match(/document\.addEventListener\(['"]gosvt:languagechange['"],\(\)=>\{([\s\S]*?)\}\);/);
 assert.ok(languageListener,'finance page must subscribe to the shared language event');
 assert.match(languageListener[1],/renderSchools\(\)[\s\S]*?renderSummary\(\)[\s\S]*?renderEntries\(\)/,'all dynamic finance sections must be re-rendered');
 assert.doesNotMatch(languageListener[1],/\b(refresh|loadSummary|loadEntries)\s*\(|\.rpc\s*\(/,'language changes must not trigger unnecessary database requests');
 assert.match(script,/gosvt_school_finance_summary/);
 assert.match(script,/gosvt_school_finance_list_entries/);
 assert.match(script,/gosvt_school_finance_create_entry/);
 assert.match(script,/gosvt_school_finance_void_entry/);
 assert.match(script,/window\.GOSVTAuditDialog\.open/);
 assert.match(script,/minLength:8/);
 assert.match(script,/maxLength:500/);
 assert.doesNotMatch(script,/window\.prompt/);
 assert.match(script,/cleanReason\.length<8\|\|cleanReason\.length>500/);
 assert.ok(script.includes(String.raw`/^[\s\uFEFF]*[=+\-@]/`),'CSV export must neutralize spreadsheet formulas even after leading whitespace');
 assert.match(script,/async function exportCsv\(\)[\s\S]*?p_limit:100,p_offset:page\*100[\s\S]*?while\(rows\.length===100\)/,'CSV export must fetch every filtered page');
 assert.doesNotMatch(script,/from\(['"]school_financial_(entries|audit_events)['"]\)/);
 assert.match(script,/\['school_owner','school_admin'\]\.includes\(role\)/);
});
