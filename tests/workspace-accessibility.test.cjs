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
    const skipLink = source.match(/<a\b[^>]*class=["'][^"']*\ba11y-skip-link\b[^"']*["'][^>]*>/i)?.[0];
    assert.ok(skipLink, relative + ' must provide a skip link');
    assert.ok(skipLink.includes('href="#' + mainId + '"'), relative + ' skip link must target its main region');
    const main = source.match(/<main\b[^>]*>/i)?.[0] || '';
    assert.ok(main.includes('id="' + mainId + '"'), relative + ' must expose the expected main region');
    assert.ok(main.includes('tabindex="-1"'), relative + ' main region must be programmatically focusable');
  }
});

test('teacher publication moderation is excluded from search indexing', () => {
  const source = fs.readFileSync(path.join(ROOT, 'teacher-publication-admin.html'), 'utf8');
  assert.match(source, /<meta\s+name=["']robots["']\s+content=["']noindex,nofollow,noarchive["']/i);
});

test('education updates page skip link moves keyboard focus to its main region', () => {
  const source = fs.readFileSync(path.join(ROOT, 'education-updates.html'), 'utf8');
  assert.match(source, /platform-accessibility\.css\?v=20261209-a11y-v1/, 'education updates must load the shared accessibility styles');
  const skipLink = source.match(/<a\b[^>]*class=["'][^"']*\ba11y-skip-link\b[^"']*["'][^>]*>/i)?.[0];
  assert.ok(skipLink, 'education updates must provide a skip link');
  assert.ok(skipLink.includes('href="#main-content"'), 'education updates skip link must target the main region');
  const main = source.match(/<main\b[^>]*>/i)?.[0] || '';
  assert.ok(main.includes('id="main-content"'), 'education updates must expose the expected main region');
  assert.ok(main.includes('tabindex="-1"'), 'education updates main region must be programmatically focusable');
});

test('professional exam skip link follows the visible authentication state', () => {
  const source = fs.readFileSync(path.join(ROOT, 'professional-exam', 'index.html'), 'utf8')
    + '<script>' + fs.readFileSync(path.join(ROOT, 'professional-exam', 'index-inline-1.js'), 'utf8') + '</script>'
    + '<script>' + fs.readFileSync(path.join(ROOT, 'professional-exam', 'index-inline-2.js'), 'utf8') + '</script>';
  assert.ok(source.includes('<a class="a11y-skip-link" href="#pexam-auth-title">'), 'initial skip link must target the visible authentication heading');
  assert.match(source, /<h1[^>]*id=["']pexam-auth-title["'][^>]*tabindex=["']-1["']/i, 'authentication heading must accept programmatic focus');
  assert.match(source, /<main[^>]*id=["']overview["'][^>]*tabindex=["']-1["']/i, 'authenticated main region must accept programmatic focus');
  assert.ok(source.includes("skipLink.setAttribute('href','#pexam-auth-title')"), 'returning to the gate must retarget the skip link');
  assert.ok(source.includes("skipLink.setAttribute('href','#overview')"), 'successful authentication must retarget the skip link');
});

test('professional exam login and registration controls use button-group semantics', () => {
  const source = fs.readFileSync(path.join(ROOT, 'professional-exam', 'index.html'), 'utf8')
    + '<script>' + fs.readFileSync(path.join(ROOT, 'professional-exam', 'index-inline-1.js'), 'utf8') + '</script>'
    + '<script>' + fs.readFileSync(path.join(ROOT, 'professional-exam', 'index-inline-2.js'), 'utf8') + '</script>';
  assert.match(source, /class=["']pexam-auth-tabs["'] role=["']group["']/, 'login/register controls are a button group, not a tablist');
  assert.doesNotMatch(source, /role=["']tablist["']|aria-selected=/, 'the page must not expose incomplete tab semantics');
  assert.ok(source.includes("button.setAttribute('aria-pressed',String(active))"), 'pressed state must follow the selected authentication view');
});
