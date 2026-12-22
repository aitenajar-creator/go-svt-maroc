const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(root,'mobile-app.html'),'utf8');
const guardian=fs.readFileSync(path.join(root,'school-guardian.html'),'utf8');

test('the unified app sends guardian and legacy parent roles to the full family portal',()=>{
  assert.match(html,/roleSet\.has\('guardian'\)\|\|roleSet\.has\('parent'\)/);
  assert.match(html,/profileRole==='parent'\?'guardian'/);
  assert.match(html,/فضاء ولي الأمر[^\n]*\/school-guardian\.html/);
  assert.doesNotMatch(html,/فضاء ولي الأمر[^\n]*\/parent-portal\.html/);
});

test('the linked family portal requires a verified guardian relationship',()=>{
  assert.match(guardian,/school-guardian\.js/);
  assert.match(guardian,/id="sg-dashboard"/);
  assert.match(guardian,/id="sg-child-select"/);
  const js=fs.readFileSync(path.join(root,'school-guardian.js'),'utf8');
  assert.match(js,/eq\('role','guardian'\)/);
  assert.match(js,/eq\('guardian_id',user\.id\)/);
  assert.match(js,/not\('verified_at','is',null\)/);
  new Function(js);
});
