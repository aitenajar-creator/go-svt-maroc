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
