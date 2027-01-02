const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = file => {
  let text = fs.readFileSync(path.join(root, file), 'utf8');
  if (file === 'mobile-app.html') text += '\n<script>' + fs.readFileSync(path.join(root, 'mobile-app-inline.js'), 'utf8') + '</script>';
  return text;
};

test('unified app routes school administrators to a standalone, role-scoped direction workspace', () => {
  const app = read('mobile-app.html');
  const page = read('school-direction.html');
  const auth = read('school-direction.js');
  const adminLogic = read('admin-virtual-school.js');
  const platformAdmin = read('admin.js');

  assert.match(app, /if\(roleSet\.has\('schoolAdmin'\)\)out\.push\([\s\S]*?\/school-direction\.html/s);
  assert.match(page, /id="virtual-school-admin-panel"/);
  assert.match(page, /school-direction\.js/);
  assert.match(auth, /school_memberships/);
  assert.match(auth, /school_owner.*school_admin.*academic_director.*coordinator/);
  assert.match(adminLogic, /gosvt:admin-session/);
  assert.match(adminLogic, /school_memberships/);
  assert.match(platformAdmin, /data\.role !== 'admin'/);
  assert.doesNotMatch(app, /finance_manager.*roleSet\.add\('admin'\)/);
});
