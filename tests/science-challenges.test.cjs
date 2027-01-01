const test=require('node:test');
const assert=require('node:assert/strict');
const {source}=require('./helpers.cjs');

test('science challenges are integrated into the laboratory catalogue and topic filters',()=>{
 const html=source('laboratory.html'),hub=source('laboratory-hub.js');
 for(const id of ['science-challenges','challenge-progress','challenge-progress-label','challenge-score','challenge-status','challenge-list','challenge-reset']) assert.ok(html.includes('id="'+id+'"'),'missing challenge control '+id);
 assert.match(html,/science-challenges\.js\?v=20270101-challenges-v1/);
 assert.match(html,/science-challenges\.css\?v=20270101-challenges-v1/);
 assert.ok(hub.includes("'science-challenges':['challenges','assessment','assessment']"));
 assert.ok(html.includes('data-hub-topic="challenges"'));
});

test('six challenges cover scientific method, data interpretation and critical reasoning in three languages',()=>{
 const js=source('science-challenges.js');
 assert.equal((js.match(/\{id:'/g)||[]).length,6);
 for(const token of ['variables','trend','correlation','hypothesis','sampling','measurement']) assert.ok(js.includes("id:'"+token+"'"));
 for(const lang of ['ar:{q:','fr:{q:','en:{q:']) assert.ok(js.includes(lang),'missing language '+lang);
 assert.match(js,/correct:\d/);
});

test('challenge feedback explains reasoning and updates session score and progress',()=>{
 const html=source('laboratory.html'),js=source('science-challenges.js');
 assert.match(js,/function updateSummary\(\)/);
 assert.match(js,/state\[index\]\.checked=true/);
 assert.match(js,/good\?t\.correct:t\.incorrect/);
 assert.match(js,/dataset\.state=good\?'correct':'incorrect'/);
 assert.match(js,/challenge-progress/);
 assert.match(html,/aria-live="polite"/);
 assert.match(js,/function render\(\)/);
});

test('challenge state resets cleanly and follows shared language changes',()=>{
 const js=source('science-challenges.js');
 assert.match(js,/state\.forEach\(s=>\{s\.selected=null;s\.checked=false;\}\)/);
 assert.match(js,/new MutationObserver/);
 assert.match(js,/attributeFilter:\['lang'\]/);
 assert.match(js,/try again|Recommencer/i);
});

test('science challenges are session-only and do not introduce unsafe activities or external storage',()=>{
 const html=source('laboratory.html'),js=source('science-challenges.js');
 assert.match(html,/لا تتضمن التحديات تجارب خطرة/);
 for(const forbidden of ['fetch(','localStorage','sessionStorage','innerHTML','XMLHttpRequest','indexedDB']) assert.ok(!js.includes(forbidden),'unexpected side effect '+forbidden);
});
