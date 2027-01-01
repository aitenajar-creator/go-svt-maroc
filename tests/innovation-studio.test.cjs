const test=require('node:test');
const assert=require('node:assert/strict');
const {source}=require('./helpers.cjs');

test('innovation studio is integrated as a discoverable laboratory activity',()=>{
 const html=source('laboratory.html'),hub=source('laboratory-hub.js'),js=source('innovation-studio.js'),css=source('innovation-studio.css');
 for(const id of ['innovation-studio','innovation-title','innovation-theme','innovation-question','innovation-hypothesis','innovation-variables','innovation-method','innovation-observations','innovation-conclusion','innovation-limitations','innovation-progress','innovation-build','innovation-export','innovation-preview','innovation-status']) assert.ok(html.includes('id="'+id+'"'),'missing innovation element '+id);
 assert.match(html,/innovation-studio\.js\?v=20270101-innovation-v1/);
 assert.match(html,/innovation-studio\.css\?v=20270101-innovation-v1/);
 assert.ok(hub.includes("'innovation-studio':['innovation','investigation','assessment']"));
 assert.ok(html.includes('data-hub-topic="innovation"'));
 assert.match(css,/@media\(max-width:620px\)/);
 assert.match(css,/\.gs-dark \.gs-innovation-studio/);
});

test('innovation templates guide safe school observation projects without hazardous activities',()=>{
 const html=source('laboratory.html'),js=source('innovation-studio.js');
 for(const key of ['biodiversity','water','waste','microclimate']) assert.ok(js.includes(key),'missing safe project template '+key);
 assert.match(html,/لا تجمع عينات مجهولة/);
 assert.match(html,/لا تستخدم مواد كيميائية أو لهباً أو أدوات حادة أو مزارع أحياء دقيقة/);
 assert.match(js,/do not collect unknown samples/);
 assert.match(js,/Do not use chemicals, flames, sharp tools or microbial cultures/);
});

test('innovation studio builds a structured project report and exports JSON',()=>{
 const html=source('laboratory.html'),js=source('innovation-studio.js');
 assert.match(js,/function buildReport\(\)/);
 assert.match(js,/format:'GO-SVT-Innovation-Project'/);
 assert.match(js,/JSON\.stringify\(currentReport,null,2\)/);
 assert.match(js,/type:'application\/json;charset=utf-8'/);
 assert.match(js,/innovation-export/);
 assert.match(html,/data-innovation-stage/);
 assert.match(js,/stageState\(\)/);
});

test('innovation studio requires a title and research question before report creation',()=>{
 const js=source('innovation-studio.js');
 assert.match(js,/if\(!title\|\|!question\)/);
 assert.match(js,/t\.required/);
 assert.match(js,/disabled=true/);
});

test('innovation studio is session-only, multilingual and free of external persistence',()=>{
 const html=source('laboratory.html'),js=source('innovation-studio.js');
 assert.match(html,/لا يُرسل هذا النموذج بياناتك إلى خادم ولا يحفظها تلقائياً/);
 for(const forbidden of ['fetch(','localStorage','sessionStorage','innerHTML','XMLHttpRequest','indexedDB']) assert.ok(!js.includes(forbidden),'unexpected side effect '+forbidden);
 assert.match(js,/new MutationObserver/);
 assert.match(js,/attributeFilter:\['lang'\]/);
 assert.match(js,/ar:\{/);assert.match(js,/fr:\{/);assert.match(js,/en:\{/);
});
