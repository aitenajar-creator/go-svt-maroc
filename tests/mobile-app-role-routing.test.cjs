const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('unified app routes school administrators to the protected virtual-school control panel', () => {
  const app = read('mobile-app.html');
  const admin = read('admin.html');
  const adminLogic = read('admin-virtual-school.js');

  assert.match(app, /roleSet\.has\('admin'\).*?tile\('🏫','إدارة المؤسسة'.*?'\/admin\.html#virtual-school-admin-panel'/s);
  assert.match(admin, /id="virtual-school-admin-panel"/);
  assert.match(admin, /admin-virtual-school\.js/);
  assert.match(adminLogic, /gosvt:admin-session/);
  assert.doesNotMatch(app, /لوحة التدبير الخاصة بالمؤسسة غير متاحة بعد/);
});
