const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
test('manager space exposes a direct virtual school management entry',()=>{
 const js=read('student-space.js');
 assert.match(js,/href="admin\.html#virtual-school-admin-panel"/);
 assert.match(js,/تدبير المدرسة الافتراضية/);
 assert.match(js,/admin\.html#tutoring-admin-panel/);
 new Function(js);
});
test('the manager entry asset cache version is refreshed and its target exists',()=>{
 const html=read('index.html'),admin=read('admin.html');
 assert.match(html,/student-space\.js\?v=20261208-virtual-school-manager-entry-v1/);
 assert.match(admin,/data-admin-tab="virtual-school-admin-panel"/);
 assert.match(admin,/id="virtual-school-admin-panel"/);
});
