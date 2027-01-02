const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=name=>{let text=fs.readFileSync(path.join(__dirname,'..',name),'utf8');if(name==='mobile-app.html')text+='\n<script>'+fs.readFileSync(path.join(__dirname,'..','mobile-app-inline.js'),'utf8')+'</script>';return text;};
const html=read('mobile-app.html');

test('mobile notifications merge local alerts, platform announcements and private platform messages',()=>{
 assert.match(html,/gosvt_platform_list_my_announcements/);
 assert.match(html,/from\('platform_contact_notifications'\)\.select\(/);
 assert.match(html,/platform_announcement/);
 assert.match(html,/platform_contact_message/);
 assert.match(html,/latestNotifications=rows;setNotificationBadge\(rows\.filter\(n=>!n\.read_at\)\.length\);updateOverview\(rows\)/);
});

test('platform notification sources degrade safely until their additive migrations are deployed',()=>{
 assert.match(html,/missingContact/);
 assert.match(html,/missingAnnouncement/);
 assert.match(html,/platformContactNotificationsAvailable=!contactError/);
 assert.match(html,/platformAnnouncementsAvailable=!announcementError/);
});

test('platform announcements and private messages use protected read RPCs',()=>{
 assert.match(html,/gosvt_platform_mark_announcement_read/);
 assert.match(html,/p_delivery_id:b\.dataset\.readAnnouncement/);
 assert.match(html,/gosvt_platform_contact_mark_read/);
 assert.match(html,/p_thread_id:b\.dataset\.readContact/);
 assert.doesNotMatch(html,/from\('platform_announcement_deliveries'\)\.update/);
});

test('realtime notification subscriptions are user-scoped and only attach available platform tables',()=>{
 assert.match(html,/table:'user_notifications',filter:'user_id=eq\.'\+uid/);
 assert.match(html,/table:'platform_announcement_deliveries',filter:'user_id=eq\.'\+uid/);
 assert.match(html,/table:'platform_contact_notifications',filter:'user_id=eq\.'\+uid/);
 assert.match(html,/if\(platformAnnouncementsAvailable\)channel=channel\.on/);
 assert.match(html,/if\(platformContactNotificationsAvailable\)channel=channel\.on/);
 assert.match(html,/requestId===sessionLoadGeneration/);
});

test('school membership administration is distinct from platform-owner administration',()=>{
 assert.match(html,/roleSet\.add\('schoolAdmin'\)/);
 assert.match(html,/if\(roleSet\.has\('schoolAdmin'\)\)out\.push/);
 assert.match(html,/schoolAdmin:'إدارة المؤسسة'/);
 assert.match(html,/roleSet\.add\(normalizedProfileRole==='admin'\?'admin':normalizedProfileRole\)/);
 assert.match(html,/school-admin\.html/);
});

test('platform management entry is shown only after a protected permissions or owner check',()=>{
 assert.match(html,/async function loadPlatformManagementEntry\(user\)/);
 assert.match(html,/gosvt_platform_my_permissions/);
 assert.match(html,/currentProfile\?\.role/);
 assert.match(html,/if\(!allowed\|\|currentUser\?\.id!==user\.id\)return/);
 assert.match(html,/loadPlatformManagementEntry\(user\)/);
});

test('role cards follow the selected site language and refresh when it changes',()=>{
 assert.match(html,/const t3=\(ar,fr,en\)=>/);
 assert.match(html,/document\.addEventListener\('gosvt:languagechange'/);
 assert.match(html,/roleTiles\(currentRoleSet,currentCanAccessFinance\)/);
 assert.match(html,/currentUser=null;currentProfile=null;currentRoleSet=new Set\(\)/);
});

test('school administration page and script preserve institution-scoped authorization and avoid direct table mutations',()=>{
 const page=read('school-admin.html'),js=read('school-admin.js');
 assert.match(page,/id="workspace"/);
 assert.match(page,/school-admin\.js/);
 assert.match(js,/ADMIN_ROLES=\['school_owner','school_admin','academic_director','coordinator','finance_manager'\]/);
 assert.match(js,/eq\('user_id',user\.id\)/);
 assert.match(js,/eq\('status','active'\)/);
 assert.match(js,/\.in\('role',ADMIN_ROLES\)/);
 assert.doesNotMatch(js,/\.insert\(/);
 assert.doesNotMatch(js,/\.update\(/);
 assert.doesNotMatch(js,/\.delete\(/);
 new Function(js);
});
