const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','mobile-app.html'),'utf8');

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
 assert.equal((html.match(/<script src="\\/language-system\\.js/g)||[]).length,1);
 assert.ok(html.indexOf('<script src="/language-system.js')<html.indexOf('<script>'));
});
