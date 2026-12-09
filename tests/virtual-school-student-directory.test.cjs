const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const js = fs.readFileSync(path.join(__dirname, '..', 'admin-virtual-school.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');

test('virtual school student directory uses the admin-only registry RPC', () => {
  assert.match(js, /client\.rpc\('gosvt_admin_student_registry'\)/);
  assert.match(js, /await verify\(state\.userId\)/);
  assert.match(js, /registry\|\|\[\]/);
});

test('student search offers name/email lookup and no longer requires UUID for normal enrollment', () => {
  assert.match(html, /id="vs-student-search"/);
  assert.match(html, /id="vs-student-directory"/);
  assert.match(html, /إضافة تلميذ إلى المؤسسة/);
  assert.match(html, /إضافة حساب آخر يدوياً بواسطة UUID/);
});

test('one-click enrollment only creates or reactivates student memberships', () => {
  assert.match(js, /role:'student',status:'active'/);
  assert.match(js, /existing\.role!=='student'/);
  assert.match(js, /\['invited','suspended','left'\]/);
  assert.match(js, /data-add-school-student/);
});

test('class enrollment accepts multiple selected students in one database insert', () => {
  assert.match(html, /id="vs-roster-student" required multiple/);
  assert.match(js, /selectedOptions/);
  assert.match(js, /insert\(rows\)/);
});

test('CSV import is client-side, bounded, and matches only the admin student registry', () => {
  assert.match(html, /id="vs-student-csv" type="file" accept="\.csv,text\/csv"/);
  assert.match(js, /function parseStudentCsv/);
  assert.match(js, /file\.size>1024\*1024/);
  assert.match(js, /emails\.length>200/);
  assert.match(js, /gosvt_admin_student_registry/);
  assert.match(js, /from\('school_memberships'\)\.insert\(rows\)/);
});
