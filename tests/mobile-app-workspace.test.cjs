const test=require('node:test');
const assert=require('node:assert/strict');
const {source}=require('./helpers.cjs');

test('unified school app starts in the role-aware home dashboard with the premium forest identity',()=>{
  const html=source('mobile-app.html');
  const css=source('mobile-app-premium.css');
  const premium=source('mobile-app-premium.js');
  assert.match(html,/mobile-app-premium\.js\?v=20261230-shared-language-v1/);
  assert.match(html,/mobile-app-premium\.css\?v=20261224-workspace-v4/);
  assert.match(html,/<button type="button" class="active" data-view="home">/);
  assert.match(html,/id="home-view" class="app-view home-view"/);
  assert.match(html,/class="a11y-skip-link skip-link" href="#main-content"/);
  assert.equal((html.match(/<a\b[^>]*href="#main-content"/g)||[]).length,1,'the workspace must expose exactly one skip link');
  assert.match(html,/id="main-content" tabindex="-1"/);
  assert.match(html,/id="overview-services"/);
  assert.match(html,/id="overview-unread"/);
  assert.match(html,/id="overview-role"/);
  assert.match(html,/setActiveView\('home'\)/);
  assert.match(html,/function updateOverview\(notifications=latestNotifications\)/);
  assert.match(html,/querySelectorAll\('#premium-sidebar \[data-premium-view\]'\)/);
  assert.match(html,/latestNotifications=rows;setNotificationBadge\(rows\.filter\(n=>!n\.read_at\)\.length\);updateOverview\(rows\)/);
  assert.match(html,/function esc\(value\)/);
  assert.match(html,/latestNotifications=\[\];\s*setNotificationBadge\(0\);/);
  assert.match(html,/home-quick-links/);
  assert.match(html,/home-recent-notifications/);
  assert.doesNotMatch(html,/setActiveView\('chats'\)/);
  assert.match(html,/embedded=1&v=20261224-chat-large-files-v2/);
  assert.match(html,/href="\/chat\.html\?v=20261224-chat-large-files-v2"/);
  assert.match(html,/out\.push\(tile\('💬',t3\('المراسلات المدرسية'/);;
  assert.doesNotMatch(html,/chat\.html\?v=20261223-8/);

  assert.match(css,/--forest-950:#08251f/);
  assert.match(css,/#premium-sidebar/);
  assert.match(css,/workspace design system v2/);
  assert.match(css,/\.skip-link:focus/);
  assert.match(css,/margin:0 286px 0 0/);
  assert.ok(!css.includes(':has('));
  assert.ok(css.includes('body.workspace-authenticated'));
  assert.ok(premium.includes('workspace-authenticated'));
  assert.match(css,/\.app-nav\{position:fixed/);
  assert.match(css,/grid-template-columns:repeat\(5,minmax\(0,1fr\)\)/);
  assert.match(css,/\.home-hero/);
  assert.match(css,/\.overview-stats/);
  assert.doesNotMatch(css,/--navy:|--blue:/);

  assert.match(premium,/class="active" data-premium-view="home"/);
  assert.match(premium,/data-premium-view="school"/);
  assert.ok(premium.indexOf('data-premium-view="school"')<premium.indexOf('data-premium-view="chats"'));
  assert.match(html,/if\(roleSet\.has\('student'\)\)/);
  assert.match(html,/if\(roleSet\.has\('teacher'\)\)/);
  assert.match(html,/if\(roleSet\.has\('guardian'\)\)/);
  assert.match(html,/school_owner','school_admin','academic_director','coordinator/);
});

test('session changes invalidate older school workspace loads and clear chat on sign-out',()=>{const html=source('mobile-app.html');assert.match(html,/sessionLoadGeneration/);assert.match(html,/requestId!==sessionLoadGeneration/);assert.match(html,/frame.removeAttribute\('src'\)/);assert.match(html,/loadNotifications\(uid,requestId=sessionLoadGeneration\)/);assert.match(html,/bindNotificationRealtime\(uid,requestId=sessionLoadGeneration\)/);});
