'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('audited reason dialog uses modal semantics, validation and focus restoration', () => {
  const js = read('audit-reason-dialog.js');
  assert.match(js, /createElement\('dialog'\)/);
  assert.match(js, /setAttribute\('aria-modal', 'true'\)/);
  assert.match(js, /setAttribute\('aria-labelledby'/);
  assert.match(js, /setAttribute\('aria-describedby'/);
  assert.match(js, /dialog\.showModal\(\)/);
  assert.match(js, /setAttribute\('role', 'alert'\)/);
  assert.match(js, /minLength/);
  assert.match(js, /maxLength/);
  assert.match(js, /previousFocus/);
  assert.match(js, /previousFocus\.focus\(\)/);
  assert.match(js, /addEventListener\('cancel'/);
  assert.match(js, /textContent = options\.title/);
  assert.match(js, /confirmAuditDialog/);
  assert.match(js, /confirmOnly/);
  assert.match(js, /cancelButton\.focus\(\)/);
  assert.doesNotMatch(js, /innerHTML/);
});

test('administration pages load the shared dialog before their controller scripts', () => {
  const platformHtml = read('platform-management.html');
  const schoolHtml = read('school-admin.html');
  const platform = read('platform-management.js');
  const school = read('school-admin.js');

  const dialogInPlatform = platformHtml.indexOf('audit-reason-dialog.js');
  const controllerInPlatform = platformHtml.indexOf('platform-management.js');
  assert.ok(dialogInPlatform > 0 && dialogInPlatform < controllerInPlatform);

  const dialogInSchool = schoolHtml.indexOf('audit-reason-dialog.js');
  const controllerInSchool = schoolHtml.indexOf('school-admin.js');
  assert.ok(dialogInSchool > 0 && dialogInSchool < controllerInSchool);

  assert.match(platform, /window\.GOSVTAuditDialog\.open\(/);
  assert.match(platform, /minLength: 20/);
  assert.match(platform, /minLength: 10/);
  assert.doesNotMatch(platform, /window\.prompt/);

  assert.match(school, /window\.GOSVTAuditDialog\.open\(/);
  assert.match(school, /minLength:5/);
  assert.match(school, /maxLength:500/);
  assert.doesNotMatch(school, /window\.prompt/);
});

test('remaining workspace and classroom pages replace native confirms with the shared dialog', () => {
  const pages = [
    ['index.html', ['student-platform-exams.js', 'student-platform.js', 'teacher-classroom.js']],
    ['teacher-school.html', ['teacher-school.js']],
    ['teacher-community.html', ['teacher-community.js']]
  ];
  for (const [page, controllers] of pages) {
    const html = read(page);
    const dialogIndex = html.indexOf('audit-reason-dialog.js');
    assert.ok(dialogIndex > 0, page + ' must load the shared dialog helper');
    for (const controller of controllers) {
      const controllerIndex = html.indexOf(controller);
      assert.ok(controllerIndex > 0, page + ' must load ' + controller);
      assert.ok(dialogIndex < controllerIndex, page + ' must load the dialog helper before ' + controller);
    }
  }

  const modules = ['student-platform.js', 'student-platform-exams.js', 'teacher-classroom.js', 'teacher-school.js', 'teacher-community.js'];
  for (const file of modules) {
    const source = read(file);
    assert.match(source, /GOSVTAuditDialog\.confirm\(/, file + ' must use the shared confirm dialog');
    assert.doesNotMatch(source, /window\.confirm\s*\(/, file + ' must not call window.confirm');
    assert.doesNotMatch(source, /(^|[^A-Za-z0-9_$.])confirm\s*\(/m, file + ' must not call native confirm');
  }
});
