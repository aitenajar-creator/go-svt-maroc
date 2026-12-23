const test=require('node:test');
const assert=require('node:assert/strict');
const {source}=require('./helpers.cjs');

test('unified school app starts in the school workspace with the premium forest identity',()=>{
  const html=source('mobile-app.html');
  const css=source('mobile-app-premium.css');
  const premium=source('mobile-app-premium.js');
  assert.match(html,/mobile-app-premium\.js\?v=20261223-7/);

  assert.match(html,/mobile-app-premium\.css\?v=20261223-7/);
  assert.match(html,/<button type="button" class="active" data-view="school">/);
  assert.match(html,/setActiveView\('school'\)/);
  assert.doesNotMatch(html,/setActiveView\('chats'\)/);
  assert.match(html,/embedded=1&v=20261223-10/);
  assert.match(html,/href="\/chat\.html\?v=20261223-10"/);
  assert.ok(html.includes("out.push(tile('💬','المراسلات المدرسية','المحادثات المباشرة مع أعضاء المؤسسة','/chat.html?v=20261223-10'))"));
  assert.doesNotMatch(html,/chat\.html\?v=20261223-8/);

  assert.match(css,/--forest-950:#08251f/);
  assert.match(css,/#premium-sidebar/);
  assert.match(css,/\.app-nav\{position:fixed/);
  assert.doesNotMatch(css,/--navy:|--blue:/);

  assert.match(premium,/class="active" data-premium-view="school"/);
  assert.ok(premium.indexOf('data-premium-view="school"')<premium.indexOf('data-premium-view="chats"'));
  assert.match(html,/if\(roleSet\.has\('student'\)\)/);
  assert.match(html,/if\(roleSet\.has\('teacher'\)\)/);
  assert.match(html,/if\(roleSet\.has\('guardian'\)\)/);
  assert.match(html,/school_owner','school_admin','academic_director','coordinator/);
});

test('session changes invalidate older school workspace loads and clear chat on sign-out',()=>{const html=source('mobile-app.html');assert.match(html,/sessionLoadGeneration/);assert.match(html,/requestId!==sessionLoadGeneration/);assert.match(html,/frame.removeAttribute\('src'\)/);assert.match(html,/loadNotifications\(uid,requestId=sessionLoadGeneration\)/);assert.match(html,/bindNotificationRealtime\(uid,requestId=sessionLoadGeneration\)/);});
