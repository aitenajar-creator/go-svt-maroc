const test=require('node:test');
const assert=require('node:assert/strict');
const {source}=require('./helpers.cjs');

test('language system keeps the existing header control instead of injecting a second yellow control',()=>{
  const js=source('language-system.js');
  assert.match(js,/var existingButton = document\.querySelector\('\.lang-switcher'\)/);
  assert.match(js,/existingButton\.addEventListener\('click', function \(\) \{ setLanguage\(nextLanguage\(current\)\); \}\)/);
  assert.doesNotMatch(js,/legacyButton\.remove\(\)/);
  assert.doesNotMatch(js,/background:#ffc107|background:#ffb300/);
  assert.match(js,/background:#174b38;color:#fff/);
});

test('language preference changes synchronize same-origin embedded pages',()=>{
  const js=source('language-system.js');
  assert.match(js,/window\.addEventListener\('storage', function \(event\)/);
  assert.match(js,/event\.key === STORAGE_KEY \|\| event\.key === 'gosvt-lang'/);
});

test('language dictionary includes the school messaging interface in French and English',()=>{
  const js=source('language-system.js');
  for(const phrase of ['المحادثات','محادثة جديدة','مجموعات الأقسام','اكتب رسالة مدرسية...','إرسال','غير متصل','متصل الآن']){
    assert.ok(js.includes("'"+phrase+"'"),'missing translation source: '+phrase);
  }
});

test('language system retranslates dynamic placeholders and accessible labels after UI updates',()=>{
  const js=source('language-system.js');
  assert.match(js,/record\.type === 'attributes'[\s\S]*?applyElement\(record\.target, current\)/);
  assert.match(js,/attributes: true, attributeFilter: \['placeholder','title','aria-label'/);
  assert.match(js,/data-gosvt-last-' \+ name/);
  assert.match(js,/currentValue !== lastApplied/);
  assert.match(js,/if \(currentValue !== translatedValue\) el\.setAttribute\(name, translatedValue\)/);
  assert.match(js,/if \(el\.textContent !== val\) el\.textContent = val/);
});

test('mobile school app retains one header language control',()=>{
  const html=source('mobile-app.html');
  assert.doesNotMatch(html,/class="install lang-switcher"/);
  const premium=source('mobile-app-premium.js');
  assert.match(premium,/id="workspace-language"/);
  assert.match(premium,/window\.GOSVTLanguage\.set\(workspaceLanguage\.value\)/);
  assert.match(premium,/dataset\.gosvtLanguageBound='true'/);
  assert.match(premium,/if\(!sharedLanguage\)\{/);
  assert.ok(html.includes("/mobile-app-premium.js?v=20261230-shared-language-v1"));
  assert.ok(html.includes('/language-system.js?v=20261230-shared-language-v1'));
});

test('premium workspace uses the microscope mark in header and sidebar',()=>{
 const html=source('mobile-app.html'); const premium=source('mobile-app-premium.js');
 assert.ok(html.includes('class="logo" aria-hidden="true"><img src="/assets/brand/microscope-generated.jpg"'));
 assert.ok(html.includes('class="home-emblem" aria-hidden="true"><img src="/assets/brand/microscope-generated.jpg"'));
 assert.ok(premium.includes('class="side-mark" aria-hidden="true"><img src="/assets/brand/microscope-generated.jpg"'));
 assert.doesNotMatch(html,/⚗/); assert.doesNotMatch(premium,/⚗/);
});
test('language system binds the existing workspace dropdown and does not inject another control',()=>{const js=source('language-system.js');assert.match(js,/getElementById\('workspace-language'\)/);assert.match(js,/workspaceSelector\.addEventListener\('change', function \(\) \{ setLanguage\(workspaceSelector\.value\); \}\)/);});

test('installed school app manifest uses the shared microscope SVG icon and installable PNG icons',()=>{const manifest=JSON.parse(source('mobile-app.webmanifest'));assert.equal(manifest.id,'/mobile-app.html');assert.deepEqual(manifest.icons[0],{src:'/gosvt-microscope.svg',sizes:'any',type:'image/svg+xml',purpose:'any'});for(const size of ['192x192','512x512'])for(const purpose of ['any','maskable'])assert.ok(manifest.icons.some(icon=>icon.src==='/android-chrome-'+size+'.png'&&icon.sizes===size&&icon.type==='image/png'&&icon.purpose===purpose),'missing '+size+' '+purpose);});

test('mobile workspace mounts its only language selector before the language system boots',()=>{
 const html=source('mobile-app.html');
 const premiumAt=html.indexOf('mobile-app-premium.js');
 const languageAt=html.indexOf('language-system.js');
 assert.ok(premiumAt>=0 && languageAt>premiumAt,'premium toolbar must exist before language-system initialization');
 assert.equal((html.match(/language-system\.js/g)||[]).length,1,'language system must load exactly once');
 assert.ok(!html.includes('<script src="/language-system.js"></script>'));
});
test('brand microscope depicts recognizable laboratory instrument components',()=>{
 const svg=source('gosvt-microscope.svg');
 for(const part of ['binocular eyepieces','objective barrels','stage','focusing knobs','foot / base']) assert.ok(svg.includes(part),'missing: '+part);
 assert.ok(svg.includes('<title id="title">GO SVT Maroc — microscope de laboratoire</title>'));
});

test('deferred language system waits for DOMContentLoaded so the premium toolbar is mounted first',()=>{const js=source('language-system.js');assert.match(js,/document\.readyState === 'loading' \|\| document\.readyState === 'interactive'[\s\S]*?addEventListener\('DOMContentLoaded', boot/);});

test('dynamic translation precomputes sorted dictionary fragments instead of sorting the dictionary per text node',()=>{
  const js=source('language-system.js');
  assert.match(js,/var FRAGMENT_KEYS = Object\.keys\(dict\)\.filter\([\s\S]*?\.sort\(function \(a, b\) \{ return b\.length - a\.length; \}\)/);
  const translateBody=js.slice(js.indexOf('function translate'),js.indexOf('function applyElement'));
  assert.match(translateBody,/for \(var fi = 0; fi < FRAGMENT_KEYS\.length; fi\+\+\)/);
  assert.doesNotMatch(translateBody,/Object\.keys\(dict\)|\.sort\(/);
  assert.match(translateBody,/source\.indexOf\(candidate\) !== -1/);
});
