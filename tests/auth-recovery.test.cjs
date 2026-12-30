'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('password recovery helper uses Supabase auth flows and accessible dialogs only', () => {
  const js = read('auth-recovery.js');
  assert.match(js, /resetPasswordForEmail\(/);
  assert.match(js, /updateUser\(\{ password \}\)/);
  assert.match(js, /PASSWORD_RECOVERY/);
  assert.match(js, /GOSVTAuditDialog/);
  assert.match(js, /createElement\('dialog'\)/);
  assert.match(js, /setAttribute\('aria-modal', 'true'\)/);
  assert.match(js, /setAttribute\('role', 'alert'\)/);
  assert.match(js, /autocomplete = 'new-password'/);
  assert.match(js, /window\.location\.replace\(cleanRecoveryUrl\(\)\)/);
  assert.doesNotMatch(js, /innerHTML/);
  assert.doesNotMatch(js, /(^|[^A-Za-z0-9_$.])alert\s*\(/m);
  assert.doesNotMatch(js, /(^|[^A-Za-z0-9_$.])prompt\s*\(/m);
  assert.doesNotMatch(js, /(^|[^A-Za-z0-9_$.])confirm\s*\(/m);
});

test('teacher and virtual-school portals load recovery helper before their controller', () => {
  const pages = [
    ['teacher-community.html', 'teacher-community.js', ['tc-auth-form', 'tc-email', 'tc-forgot-password']],
    ['teacher-school.html', 'teacher-school.js', ['ts-login-form', 'ts-email', 'ts-forgot-password']],
    ['school-student.html', 'school-student.js', ['ss-login-form', 'ss-email', 'ss-forgot-password']]
  ];
  for (const [page, controller, ids] of pages) {
    const html = read(page);
    const helperIndex = html.indexOf('auth-recovery.js');
    const controllerIndex = html.indexOf(controller);
    assert.ok(helperIndex > 0, page + ' must load auth-recovery.js');
    assert.ok(controllerIndex > 0, page + ' must load ' + controller);
    assert.ok(helperIndex < controllerIndex, page + ' must load auth-recovery.js before ' + controller);
    const js = read(controller);
    assert.match(js, /GOSVTAuthRecovery\.attach\(\{/);
    for (const id of ids) assert.ok(js.includes("'" + id + "'") || js.includes('"' + id + '"'), controller + ' must wire ' + id);
  }
  assert.match(read('teacher-community.html'), /audit-reason-dialog\.js/);
  assert.match(read('teacher-school.html'), /audit-reason-dialog\.js/);
  assert.match(read('school-student.html'), /audit-reason-dialog\.js/);
});

test('administration and family portals load recovery helper before their controller', () => {
  const pages = [
    ['admin.html', 'admin.js', ['login-form', 'admin-email', 'login-message', 'admin-forgot-password']],
    ['school-direction.html', 'school-direction.js', ['direction-login-form', 'direction-email', 'direction-login-error', 'direction-forgot-password']],
    ['school-guardian.html', 'school-guardian.js', ['sg-login-form', 'sg-email', 'sg-login-message', 'sg-forgot-password']],
    ['parent-portal.html', 'form', ['form', 'email', 'login-status', 'parent-forgot-password']]
  ];
  for (const [page, controller, ids] of pages) {
    const html = read(page);
    const helperIndex = html.indexOf('auth-recovery.js');
    const dialogIndex = html.indexOf('audit-reason-dialog.js');
    assert.ok(helperIndex > 0, page + ' must load auth-recovery.js');
    assert.ok(dialogIndex > 0 && dialogIndex < helperIndex, page + ' must load the audit dialog before recovery');
    if (page === 'parent-portal.html') {
      assert.match(html, /GOSVTAuthRecovery\.attach\(\{/);
      for (const id of ids) assert.ok(html.includes("'" + id + "'"), page + ' must wire ' + id);
      continue;
    }
    const controllerIndex = html.indexOf(controller);
    assert.ok(controllerIndex > helperIndex, page + ' must load auth-recovery.js before ' + controller);
    const js = read(controller);
    assert.match(js, /GOSVTAuthRecovery\.attach\(\{/);
    for (const id of ids) assert.ok(js.includes("'" + id + "'") || js.includes('"' + id + '"'), controller + ' must wire ' + id);
  }
});

test('mobile, chat, professional exam and publication review portals wire recovery helper', () => {
  const pages = [
    ['mobile-app.html', "formId:'login-form'", "emailId:'email'", "messageId:'login-status'", "forgotId:'mobile-app-forgot-password'"],
    ['chat.html', "formId:'login-form'", "emailId:'email'", "messageId:'login-status'", "forgotId:'chat-forgot-password'"],
    ['professional-exam/index.html', "formId:'pexam-auth-form'", "emailId:'pexam-email'", "messageId:'pexam-auth-message'", "forgotId:'pexam-forgot-password'"],
    ['teacher-publication-admin.html', "formId:'login'", "emailId:'email'", "messageId:'status'", "forgotId:'tpub-forgot-password'"]
  ];
  for (const [page, ...markers] of pages) {
    const html = read(page);
    const helperIndex = html.indexOf('auth-recovery.js');
    const dialogIndex = html.indexOf('audit-reason-dialog.js');
    assert.ok(helperIndex > 0, page + ' must load auth-recovery.js');
    assert.ok(dialogIndex > 0 && dialogIndex < helperIndex, page + ' must load the audit dialog before recovery');
    const code = page === 'teacher-publication-admin.html' ? read('teacher-publication-admin.js') : html;
    assert.ok(code.includes('GOSVTAuthRecovery.attach({'), page + ' must call attach');
    for (const marker of markers) assert.ok(code.includes(marker), page + ' must wire ' + marker);
    if (page === 'teacher-publication-admin.html') {
      assert.ok(html.indexOf('auth-recovery.js') < html.indexOf('teacher-publication-admin.js'), 'publication helper must load before its controller');
    }
  }
});
