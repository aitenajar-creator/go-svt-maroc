const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const html=read('mobile-app.html');

test('mobile app loads the shared trilingual language system before its own application script',()=>{
 const languageIndex=html.indexOf('<script src="/language-system.js');
 const inlineIndex=html.indexOf('<script>',languageIndex);
 assert.ok(languageIndex>=0&&inlineIndex>languageIndex);
 assert.match(html,/window\.GOSVTLanguage\?\.get\?\./);
});

test('mobile notifications merge user-scoped platform announcements and localize by the selected site language',()=>{
 assert.match(html,/gosvt_platform_list_my_announcements/);
 assert.match(html,/\['title_'\+lang\]/);
 assert.match(html,/\['body_'\+lang\]/);
 assert.match(html,/lang==='fr'\?'fr-FR':lang==='en'\?'en-GB':'ar-MA'/);
 assert.match(html,/table:'platform_announcement_deliveries'/);
 assert.match(html,/data-read-announcement/);
});

test('platform announcement read receipts use the authenticated RPC and dynamic notification text is escaped',()=>{
 assert.match(html,/gosvt_platform_mark_announcement_read/);
 assert.match(html,/const esc=value=>String\(value==null\?'':value\)\.replace/);
 assert.doesNotMatch(html,/from\('platform_announcement_deliveries'\)\.update/);
});
test('mobile notification loading remains compatible before the announcement migration is available',()=>{
 assert.match(html,/missingAnnouncementRpc/);
 assert.match(html,/platformAnnouncementsAvailable=!announcementError/);
 assert.match(html,/if\(platformAnnouncementsAvailable\)channel=channel\.on/);
});


test('mobile notifications surface private platform messages with a protected thread link and live updates',()=>{
 assert.match(html,/from\('platform_contact_notifications'\)\.select\(/);
 assert.match(html,/\.eq\('user_id',uid\)/);
 assert.match(html,/platformContactNotificationsAvailable=!contactError/);
 assert.match(html,/\['title_'\+lang\]/);
 assert.match(html,/\['message_'\+lang\]/);
 assert.match(html,/table:'platform_contact_notifications',filter:'user_id=eq\.'\+uid/);
 assert.match(html,/action_url:n\.action_url/);
});
test('mobile notification loading degrades safely before the contact-notification migration is deployed',()=>{
 assert.match(html,/missingContactNotifications/);
 assert.match(html,/if\(platformContactNotificationsAvailable\)channel=channel\.on/);
});

test('private-message read receipts refresh the app notification badge in realtime',()=>{
 assert.match(html,/event:'\*',schema:'public',table:'platform_contact_notifications'/);
});
test('private contact notification read actions use the protected thread RPC, not the general notification table',()=>{
 assert.match(html,/select\('id,thread_id,title_ar,title_fr,title_en/);
 assert.match(html,/data-read-contact/);
 assert.match(html,/gosvt_platform_contact_mark_read/);
 assert.match(html,/p_thread_id:b\.dataset\.readContact/);
});

test('mobile app loads the shared language runtime exactly once before application startup',()=>{
 assert.equal(html.split('src="/language-system.js').length-1,1);
 assert.ok(html.indexOf('<script src="/language-system.js')<html.indexOf('<script>'));
});


test('authenticated users land on the role-aware school dashboard while messaging remains available as a separate tab',()=>{
 assert.match(html,/<button type="button" class="active" data-view="school">/);
 assert.match(html,/<section id="school-view" class="app-view school-view">/);
 assert.match(html,/<section id="chats-view" class="app-view chat-view hidden">/);
 assert.match(html,/setActiveView\('school'\)/);
 assert.match(html,/data-view="chats"/);
 assert.match(html,/id="chat-frame"/);
});

test('dashboard visual system provides desktop navigation rail and preserves mobile breakpoints',()=>{
 assert.match(html,/grid-template-areas:"welcome welcome" "nav content" "status status"/);
 assert.match(html,/#dashboard>\.app-nav\{grid-area:nav/);
 assert.match(html,/@media\(min-width:900px\)/);
 assert.match(html,/@media\(min-width:1250px\)/);
 assert.match(html,/@media\(max-width:420px\)/);
 assert.match(html,/@media\(max-width:360px\)/);
});

test('dashboard controls and shortcut cards expose visible keyboard focus and hover feedback',()=>{
 assert.match(html,/\.tile:focus-visible/);
 assert.match(html,/\.app-nav button:focus-visible/);
 assert.match(html,/\.tile:not\(\.disabled\):hover/);
 assert.match(html,/@media\(prefers-reduced-motion:reduce\)/);
});


test('dashboard shell and primary navigation expose Arabic, French and English labels',()=>{
 for(const label of ['المحادثات','المدرسة','التنبيهات','حسابي']){
  assert.ok(html.includes('data-lang-ar="'+label+'"'));
 }
 assert.match(html,/data-lang-fr="Messages"/);
 assert.match(html,/data-lang-en="School"/);
 assert.match(html,/data-lang-fr="Notifications"/);
 assert.match(html,/data-lang-en="My account"/);
 assert.match(html,/data-lang-fr="Votre école virtuelle, à portée de main\."/);
});


test('role-based service cards use the selected application language and escape dynamic labels',()=>{
 assert.match(html,/const t3=\(ar,fr,en\)=>/);
 assert.match(html,/function roleTiles\(roleSet\)/);
 assert.match(html,/t3\('فضاء التلميذ','Espace élève','Student space'\)/);
 assert.match(html,/t3\('فضاء الأستاذ','Espace enseignant','Teacher space'\)/);
 assert.match(html,/t3\('فضاء ولي الأمر','Espace parent','Parent space'\)/);
 assert.match(html,/esc\(title\)/);
 assert.match(html,/esc\(desc\)/);
});

test('school administration links to the dedicated institution workspace',()=>{
 assert.match(html,/school-admin\.html/);
 assert.doesNotMatch(html,/واجهة التدبير المدرسي قيد الاستكمال/);
 assert.match(html,/إدارة المؤسسة/);
});


test('role-based cards are re-rendered when the shared language selector changes and role cache is cleared on logout',()=>{
 assert.match(html,/document\.addEventListener\('gosvt:languagechange'/);
 assert.match(html,/\$\('tiles'\)\.innerHTML=roleTiles\(currentRoleSet\)/);
 assert.match(html,/currentRoleSet=new Set\(roleSet\)/);
 assert.match(html,/if\(!user\)\{currentRoleSet=new Set\(\)/);
});


test('school administration card opens a dedicated institution dashboard instead of the platform-owner admin console',()=>{
 assert.match(html,/school-admin\.html/);
 const page=read('school-admin.html'),js=read('school-admin.js'),css=read('school-admin.css');
 assert.match(page,/id="workspace"/);
 assert.match(page,/school-admin\.js/);
 assert.match(page,/language-system\.js/);
 assert.match(js,/school_memberships/);
 assert.match(js,/virtual_schools/);
 assert.match(js,/ADMIN_ROLES=\['school_owner','school_admin','academic_director','coordinator','finance_manager'\]/);
 assert.match(js,/eq\('user_id',user\.id\)/);
 assert.match(js,/eq\('status','active'\)/);
 assert.match(js,/\.in\('role',ADMIN_ROLES\)/);
 assert.match(js,/\.in\('id',ids\)/);
 assert.doesNotMatch(js,/from\('profiles'\).*role.*admin/);
 assert.match(css,/@media\(max-width:700px\)/);
 new Function(js);
});

test('institution dashboard scopes school data and gates class operations by role',()=>{
 const js=read('school-admin.js'),page=read('school-admin.html');
 for(const table of ['school_memberships','school_classes','school_academic_years','school_departments'])assert.ok(js.includes("count('"+table+"'")||js.includes("from('"+table+"')"),table);
 assert.match(js,/eq\('school_id',school\.id\)/);
 assert.match(js,/head:true/);
 assert.doesNotMatch(js,/\.insert\(/);
 assert.doesNotMatch(js,/\.update\(/);
 assert.doesNotMatch(js,/\.delete\(/);
 assert.match(page,/id="class-operations"/);
 assert.match(js,/CLASS_MANAGER_ROLES=\['school_owner','school_admin','academic_director'\]/);
 assert.match(page,/data-lang-ar=/);
 assert.match(page,/data-lang-fr=/);
 assert.match(page,/data-lang-en=/);
});


test('platform administrator identity is not conflated with an institution membership role',()=>{
 assert.match(html,/roleSet\.add\('schoolAdmin'\)/);
 assert.match(html,/if\(roleSet\.has\('schoolAdmin'\)\)out\.push/);
 assert.match(html,/schoolAdmin:'إدارة المؤسسة'/);
 assert.match(html,/profileRole==='admin'\?'admin':profileRole/);
});
