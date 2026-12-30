const test=require('node:test');
const assert=require('node:assert/strict');
const {source,between,browser,node}=require('./helpers.cjs');

test('teacher community actions use the shared accessible status region instead of blocking alerts',()=>{
 const html=source('teacher-community.html'),js=source('teacher-community.js');
 assert.match(html,/id="tc-action-status" class="tc-action-status" role="status" aria-live="polite" aria-atomic="true"/);
 assert.doesNotMatch(js,/\b(?:window\.)?alert\s*\(/);
 assert.match(html,/teacher-community\.js\?v=20261230-accessible-actions-v1/);
});

test('community action notices announce tones and clear themselves without touching page content',()=>{
 const js=source('teacher-community.js'),timers=[];
 const b=browser({setTimeout:(fn,ms)=>{timers.push({fn,ms});return timers.length;},clearTimeout:()=>{}});
 const el=node();b.nodes.set('tc-action-status',el);
 b.context.$=id=>b.nodes.get(id)||null;
 b.run(between(js,'  let actionStatusTimer = null;','  function updateSelectedFileHint'));
 b.context.notifyAction('تم الحفظ','success');
 assert.equal(el.textContent,'تم الحفظ');
 assert.equal(el.classList.contains('is-success'),true);
 assert.equal(el.classList.contains('is-error'),false);
 assert.equal(timers.length,1);
 assert.equal(timers[0].ms,9000);
 timers[0].fn();
 assert.equal(el.textContent,'');
 assert.equal(el.classList.contains('is-success'),false);
 b.context.notifyAction('تعذر الحفظ','error');
 assert.equal(el.classList.contains('is-error'),true);
 b.context.notifyAction('');
 assert.equal(el.textContent,'');
 assert.equal(el.classList.contains('is-error'),false);
});
