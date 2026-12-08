const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {root}=require('./helpers.cjs');

test('student lab activity metric uses the same rolling 30-day window as focus time',()=>{
  const source=fs.readFileSync(path.join(root,'student-platform.js'),'utf8');
  assert.match(source,/const events=store\.state\.events\.filter\(x=>Date\.parse\(x\.occurred_at\)>Date\.now\(\)-30\*86400000\)/);
  assert.match(source,/labs:events\.filter\(x=>x\.event_kind==='lab'\)\.length/);
  assert.match(source,/stat\('حالات تجريبية',m\.labs,'حالة','السجل المتاح خلال 30 يومًا'/);
  assert.match(source,/events_last_30_days:store\.state\.events\.filter\(x=>Date\.parse\(x\.occurred_at\)>Date\.now\(\)-30\*86400000\)/);
});

test('student global search preserves focus and caret while live results rerender',()=>{
  const source=fs.readFileSync(path.join(root,'student-platform.js'),'utf8');
  assert.ok(source.includes('const activeElement=document.activeElement;'));
  assert.ok(source.includes("activeElement?.id==='sp-global-search'"));
  assert.ok(source.includes('target.setSelectionRange(searchSelection.start,searchSelection.end)'));
});
