'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const WORKSPACE_PAGES = [
  ['school-admin.html', 'school-main'],
  ['school-student.html', 'ss-main-content'],
  ['teacher-school.html', 'ts-main-content'],
  ['student-physiology-lab.html', 'student-main-content'],
  ['student-task-categories.html', 'student-task-main-content'],
  ['mobile-app.html', 'main-content'],
  ['teacher-publication-admin.html', 'publication-admin-main']
];

test('key school, student and teacher workspaces expose a working skip link', () => {
  for (const [relative, mainId] of WORKSPACE_PAGES) {
    const source = fs.readFileSync(path.join(ROOT, relative), 'utf8');
    assert.match(source, /platform-accessibility\.css\?v=20261226-workspace-a11y-v1/, relative + ' must load the shared accessibility layer');
    assert.match(source, new RegExp('<a\\b(?=[^>]*class=["\\'][^"\\']*\\ba11y-skip-link\\b)[^>]*href=["\\']#' + mainId + '["\\']', 'i'), relative + ' must link directly to its main region');
    assert.match(source, new RegExp('<main\\b(?=[^>]*id=["\\']' + mainId + '["\\'])(?=[^>]*tabindex=["\\']-1["\\'])', 'i'), relative + ' main region must be programmatically focusable');
  }
});

test('teacher publication moderation is excluded from search indexing', () => {
  const source = fs.readFileSync(path.join(ROOT, 'teacher-publication-admin.html'), 'utf8');
  assert.match(source, /<meta\\s+name=["\\']robots["\\']\\s+content=["\\']noindex,nofollow,noarchive["\\']/i);
});
