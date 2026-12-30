'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'platform-management.html'), 'utf8');
const js = fs.readFileSync(path.join(root, 'platform-management.js'), 'utf8');
const migration = fs.readFileSync(path.join(root, 'supabase/migrations/20261223214407_platform_manager_governance.sql'), 'utf8');
const languageSystem = fs.readFileSync(path.join(root, 'language-system.js'), 'utf8');

test('platform command centre uses the site-wide Arabic, French and English language system', () => {
  assert.match(html, /language-system\.js/);
  assert.match(languageSystem, /var LANGS = \['ar', 'fr', 'en'\]/);
  assert.match(html, /data-lang-ar=/);
  assert.match(html, /data-lang-fr=/);
  assert.match(html, /data-lang-en=/);
  assert.match(html, /<html lang="ar" dir="rtl">/);
});

test('command centre uses authenticated permission RPCs instead of profile role mutation', () => {
  assert.match(js, /permissions\.includes\('schools\.manage'\)/);
  assert.match(js, /gosvt_platform_list_managers/);
  assert.match(js, /gosvt_platform_set_manager/);
  assert.match(js, /gosvt_platform_review_chat/);
  assert.doesNotMatch(js, /\.from\(['"]chat_messages['"]\)/);
  assert.doesNotMatch(js, /\.from\(['"]chat_group_messages['"]\)/);
});

test('manager actions require explicit permissions and conversation review reason', () => {
  assert.match(js, /permissions\.includes\('schools\.manage'\)/);
  assert.match(js, /permissions\.includes\('schools\.manage'\)/);
  assert.match(js, /reason\.trim\(\)\.length < 20/);
  assert.match(js, /reason\.trim\(\)\.length < 20/);
  assert.match(migration, /char_length\(btrim\(p_reason\)\) not between 20 and 1000/i);
});

test('manager administration is owner-only and the interface does not grant client table access', () => {
  assert.match(js, /gosvt_platform_list_managers/);
  assert.match(migration, /if \(select auth\.uid\(\)\) is null or not gosvt_governance_private\.platform_owner\(\)/i);
  assert.match(migration, /revoke all on public\.platform_staff_roles from public, anon, authenticated/i);
});

test('mobile app shows the platform command centre entry only after a permission RPC authorizes the account', () => {
  const mobile = fs.readFileSync(path.join(root, 'mobile-app.html'), 'utf8');
  assert.match(mobile, /async function loadPlatformManagementEntry\(user\)/);
  assert.match(mobile, /gosvt_platform_my_permissions/);
  assert.match(mobile, /currentProfile\?\.role/);
  assert.match(mobile, /permissions\.length>0/);
  assert.match(mobile, /if\(!allowed\|\|currentUser\?\.id!==user\.id\)return/);
  assert.match(mobile, /permissions\.includes\('communications\.send'\)/);
  assert.match(mobile, /permissions\.includes\('schools\.manage'\)/);
  assert.match(mobile, /platform-management\.html/);
  assert.match(mobile, /language-system\.js/);
});

test('aggregate platform metrics are permission-gated, trilingual and loaded through the RPC', () => {
  assert.match(html, /id="pm-overview-card"/);
  assert.match(html, /value="schools\.manage"/);
  assert.match(html, /data-lang-ar=.*الإحصائيات الإجمالية/s);
  assert.match(html, /data-lang-fr=.*statistiques agrégées/s);
  assert.match(html, /data-lang-en=.*aggregate platform statistics/s);
  assert.match(js, /gosvt_platform_overview/);
  assert.match(js, /permissions\.includes\('schools\.manage'\)/);
  assert.match(js, /tasks\.push\(loadOverview\(\)\)/);
  assert.match(js, /platform\.overview/);
});
test('school directory is trilingual, capability-gated and uses only the audited RPC', () => {
  assert.match(html, /value="schools\.manage"/);
  assert.match(html, /value="schools\.manage"/);
  assert.match(html, /data-lang-ar=.*المؤسسات المدرسية/s);
  assert.match(html, /data-lang-fr=.*Établissements scolaires/is);
  assert.match(html, /data-lang-en=.*School institutions/is);
  assert.match(js, /gosvt_platform_list_schools/);
  assert.match(js, /permissions\.includes\('schools\.manage'\)/);
  assert.match(js, /pm-schools-search-form/);
  assert.match(js, /pm-schools-next/);
  assert.doesNotMatch(js, /\.from\(['"]virtual_schools['"]\)/);
});
test('school directory UI refreshes language-dependent labels and renders server data as text', () => {
  assert.match(js, /placeholder = t\('schoolSearch'\)/);
  assert.match(js, /node\('strong', row\.school_name/);
  assert.match(js, /node\('small', t\('schoolStatus'\)/);
  assert.match(js, /schoolActive:/);
});
test('school details use the audited RPC, remain permission-gated and render trilingual aggregate groups', () => {
  assert.match(html, /id="pm-school-detail"/);
  assert.match(html, /id="pm-school-detail-back"/);
  assert.match(js, /gosvt_platform_school_detail/);
  assert.match(js, /detailButton\.addEventListener/);
  assert.match(js, /permissions\.includes\('schools\.manage'\)/);
  assert.match(js, /schoolMembersActive:/);
  assert.match(js, /schoolSubmissionsGraded:/);
  assert.match(js, /schoolDetailFailed:/);
  assert.match(js, /node\('small', label \+ ': '/);
  assert.doesNotMatch(js, /\.from\(['"]school_memberships['"]\)/);
});
test('institution detail dynamic labels are provided in all three languages', () => {
  for (const key of ['schoolDetails','schoolDetailFailed','schoolClassesPaused','schoolMembersInvited','schoolSubmissionsGraded','schoolAttendance']) {
    assert.equal((js.match(new RegExp(key + ':', 'g')) || []).length, 3, key + ' must exist in ar/fr/en');
  }
  assert.match(html, /id="pm-school-detail" class="pm-card pm-hidden"/);
  assert.match(js, /schoolStatusLabel\(row\.school_status\)/);
});
test('school lifecycle controls are delegated separately and require confirmation, reason and the audited RPC', () => {
  assert.match(html, /value="schools\.manage"/);
  assert.match(html, /data-lang-ar=.*تعليقها مع سبب موثق/s);
  assert.match(html, /data-lang-fr=.*suspendre les établissements avec motif documenté/is);
  assert.match(html, /data-lang-en=.*Activate or suspend institutions with a documented reason/is);
  assert.match(js, /permissions\.includes\('schools\.manage'\)/);
  assert.match(js, /window\.GOSVTAuditDialog\.open\(/);
  assert.match(js, /schoolStatusReason/);
  assert.match(js, /minLength: 20/);
  assert.match(html, /audit-reason-dialog\.js/);
  assert.doesNotMatch(js, /window\.prompt/);
  assert.match(js, /reason\.trim\(\)\.length < 20/);
  assert.match(js, /gosvt_platform_set_school_status/);
  assert.match(js, /canReadSchools\(\)/);
  assert.match(js, /schoolConfirmSuspend:/);
  assert.match(js, /schoolStatusSuccessActivate:/);
});
test('communications center is permission-gated and publishes fully translated announcements to selected role groups', () => {
  assert.match(html, /id="pm-communications-card" class="pm-card pm-hidden"/);
  assert.match(html, /value="communications\.send"/);
  for (const lang of ['ar','fr','en']) {
    assert.match(html, new RegExp('pm-announcement-title-' + lang));
    assert.match(html, new RegExp('pm-announcement-body-' + lang));
  }
  assert.match(html, /value="school_management"/);
  assert.match(js, /permissions\.includes\('communications\.send'\)/);
  assert.match(js, /gosvt_platform_publish_announcement/);
  assert.match(js, /school_owner','school_admin','academic_director','coordinator','finance_manager/);
  assert.match(js, /window\.GOSVTAuditDialog\.confirm\(/);
  assert.match(js, /t\('announcementConfirm'\)/);
  assert.doesNotMatch(js, /window\.(confirm|prompt)\(/);
  assert.match(js, /t\('announcementSuccess'\)\.replace\('\{count\}'/);
  assert.match(js, /announcementUnauthorized:/);
});


test('announcement archive is permission-gated, paginated, multilingual and aggregate-only in the interface',()=>{
  assert.match(html,/id="pm-announcement-archive-card" class="pm-card pm-hidden"/);
  assert.match(html,/id="pm-announcement-archive-list"/);
  assert.match(html,/id="pm-announcement-archive-prev"/);
  assert.match(html,/id="pm-announcement-archive-next"/);
  assert.match(js,/gosvt_platform_list_announcements/);
  assert.match(js,/canReadAnnouncementArchive\(\)/);
  assert.match(js,/permissions\.includes\('communications\.send'\) \|\| permissions\.includes\('audit\.read'\)/);
  assert.match(js,/announcementArchivePageSize/);
  assert.match(js,/announcementArchiveOffset/);
  assert.match(js,/announcementArchiveRead:/);
  assert.match(js,/announcementArchiveUnread:/);
  assert.match(js,/announcementArchiveFailed:/);
  assert.doesNotMatch(js,/\.from\(['"]platform_announcement_deliveries['"]\)/);
  assert.doesNotMatch(js,/\.from\(['"]platform_announcements['"]\)/);
});


test('private manager messaging is linked from the permission-gated communications centre', () => {
  const page = fs.readFileSync(path.join(root, 'platform-messages.html'), 'utf8');
  assert.match(html, /href="\/platform-messages\.html"/);
  assert.match(page, /language-system\.js/);
  assert.match(page, /data-lang-ar=/);
  assert.match(page, /data-lang-fr=/);
  assert.match(page, /data-lang-en=/);
  assert.match(page, /gosvt_platform_contact_send_to_roles/);
  assert.match(page, /gosvt_platform_contact_list_threads/);
  assert.match(page, /gosvt_platform_contact_list_messages/);
  assert.match(page, /gosvt_platform_contact_mark_read/);
  assert.match(page, /gosvt_platform_contact_reply/);
  assert.match(page, /setInterval\(\(\)=>/);
  assert.match(page, /separate thread|محادثة منفصلة|conversation distinct/i);
});

test('private messaging SQL isolates recipients and restricts every data operation to RPCs', () => {
  const sql = fs.readFileSync(path.join(root, 'supabase/migrations/20261223214418_platform_direct_messaging.sql'), 'utf8');
  assert.match(sql, /unique \(manager_id, recipient_id\)/i);
  assert.match(sql, /recipient_id=v_user/);
  assert.match(sql, /manager_id=v_user and gosvt_governance_private\.platform_has_permission\('communications\.send'\)/);
  assert.match(sql, /revoke all on public\.platform_contact_threads from public,anon,authenticated/i);
  assert.match(sql, /revoke all on public\.platform_contact_messages from public,anon,authenticated/i);
  assert.match(sql, /platform\.contact_campaign_sent/);
});


test('signed-in mobile app provides a direct path to private platform management messaging', () => {
  const mobile = fs.readFileSync(path.join(root, 'mobile-app.html'), 'utf8');
  assert.match(mobile, /platform-messages-entry/);
  assert.match(mobile, /link\.href='\/platform-messages\.html'/);
  assert.match(mobile, /permissions\.includes\('communications\.send'\)/);
  assert.match(mobile, /t3\('مراسلات إدارة المنصة','Messagerie de la direction','Platform management messages'\)/);
});


test('platform messaging opens only a thread already returned by the authenticated inbox RPC',()=>{
 const page=fs.readFileSync(path.join(root,'platform-messages.html'),'utf8');
 assert.match(page,/new URLSearchParams\(window\.location\.search\)\.get\('thread'\)/);
 assert.match(page,/threads\.some\(t=>t\.thread_id===requestedThread\)/);
 assert.match(page,/gosvt_platform_contact_list_messages/);
});

test('platform messaging announces status changes and identifies the active thread accessibly',()=>{
 const page=fs.readFileSync(path.join(root,'platform-messages.html'),'utf8');
 for(const id of ['login-status','list-status','campaign-status','reply-status']){
  assert.match(page,new RegExp(`id="${id}"[^>]*role="status"[^>]*aria-live="polite"`),`${id} must be a polite live status region`);
 }
 assert.match(page,/id="messages"[^>]*role="log"[^>]*aria-live="polite"/);
 assert.match(page,/id="thread-view"[^>]*aria-labelledby="thread-title"/);
 assert.match(page,/id="thread-title" tabindex="-1"/);
 assert.match(page,/id="send-campaign"[^>]*type="button"/);
 assert.match(page,/type="button" class="thread /);
 assert.match(page,/aria-current="true"/);
 assert.match(page,/const focused=document\.activeElement\?\.closest\?\.\('\[data-thread\]'\)/);
 assert.match(page,/find\(b=>b\.dataset\.thread===focused\)/);
 assert.match(page,/\$\('thread-title'\)\.focus\(\)/);
});
