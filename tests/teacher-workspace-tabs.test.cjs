const test=require('node:test');
const assert=require('node:assert/strict');
const {source,between,browser,node}=require('./helpers.cjs');

test('teacher workspace navigation exposes complete tab and panel semantics',()=>{
 const html=source('teacher-school.html'),js=source('teacher-school.js');
 assert.match(html,/class="ts-side-nav" role="tablist" aria-orientation="vertical"/);
 for(const name of ['attendance','assessments','roster','resources','homework','planning','meetings']){
  assert.ok(html.includes(`id="ts-tab-${name}"`),`missing tab id for ${name}`);
  assert.ok(html.includes(`aria-controls="ts-${name}"`),`missing aria-controls for ${name}`);
  assert.match(html,new RegExp(`id="ts-${name}"[^>]*role="tabpanel"[^>]*aria-labelledby="ts-tab-${name}"`));
 }
 assert.match(html,/teacher-school\.js\?v=20261230-attendance-partial-v1/);
 assert.match(js,/ArrowDown/);assert.match(js,/event\.preventDefault\(\)/);
 assert.match(js,/activeTab\(tsTabs\[next\]\.dataset\.tsTab,true\)/);
});

test('teacher workspace tab switching synchronizes selected state, visibility and focus',()=>{
 const js=source('teacher-school.js');
 const b=browser();let focused=null;
 const names=['attendance','assessments','roster','resources','homework','planning','meetings'];
 const tabs=names.map(name=>{const tab=node();tab.dataset.tsTab=name;tab.focus=()=>{focused=tab;};return tab;});
 names.forEach((name,i)=>{const panel=node();panel.hidden=i!==0;b.nodes.set('ts-'+name,panel);});
 b.context.document.querySelectorAll=()=>tabs;
 b.context.document.querySelector=selector=>tabs.find(tab=>selector.includes('"'+tab.dataset.tsTab+'"'))||null;
 b.context.$=id=>b.nodes.get(id)||null;
 b.run(between(js,'const tsTabNames=','async function verifyTeacher'));
 b.context.activeTab('resources');
 assert.equal(b.nodes.get('ts-attendance').hidden,true);
 assert.equal(b.nodes.get('ts-resources').hidden,false);
 const resourceTab=tabs.find(tab=>tab.dataset.tsTab==='resources');
 assert.equal(resourceTab.getAttribute('aria-selected'),'true');
 assert.equal(resourceTab.tabIndex,0);
 assert.equal(tabs.find(tab=>tab.dataset.tsTab==='attendance').getAttribute('aria-selected'),'false');
 assert.equal(tabs.find(tab=>tab.dataset.tsTab==='attendance').tabIndex,-1);
 b.context.activeTab('planning',true);
 assert.equal(focused&&focused.dataset.tsTab,'planning');
 assert.equal(b.nodes.get('ts-planning').hidden,false);
 b.context.activeTab('unknown-tab');
 assert.equal(b.nodes.get('ts-attendance').hidden,false);
 assert.equal(b.nodes.get('ts-planning').hidden,true);
});
