const test = require('node:test');
const assert = require('node:assert/strict');
const { source } = require('./helpers.cjs');

const html = source('index.html');
const css = source('student-space-personal-panels.css');
const studentSpace = source('student-space.js');

test('personal panel stylesheet is loaded after the existing student platform styles', () => {
  const platform = html.indexOf('student-platform.css');
  const panels = html.indexOf('student-space-personal-panels.css');
  assert.ok(platform >= 0, 'existing student platform stylesheet must remain linked');
  assert.ok(panels > platform, 'personal panel styles must load after the platform stylesheet');
});

test('personal panel CSS remains scoped to the student space', () => {
  const selectors = css.split('\n')
    .map(line => line.trim())
    .filter(line => line && !line.startsWith('/*') && !line.startsWith('*') &&
      !line.startsWith('@') && line.endsWith('{'));
  assert.ok(selectors.length > 20, 'expected the panel styling rules to be present');
  for (const selector of selectors) {
    assert.ok(selector.startsWith('#student-space'),
      'unscoped selector could affect another page: ' + selector);
  }
});

test('notes styling targets the existing notes form, cards and delete control', () => {
  for (const selector of [
    '#student-space .gs-note-form',
    '#student-space .gs-notes-grid',
    '#student-space .gs-note-card',
    '#student-space .gs-note-delete'
  ]) assert.ok(css.includes(selector), 'missing notes style: ' + selector);

  assert.ok(studentSpace.includes('id="gs-note-form"'));
  assert.ok(studentSpace.includes('class="gs-note-card"'));
  assert.ok(studentSpace.includes('class="gs-note-delete"'));
  assert.ok(studentSpace.includes("queueCloudDeletion('notes', deletedId, uid)"),
    'the existing cloud deletion path must remain intact');
});

test('favorites styling targets the existing list and remove control without replacing handlers', () => {
  for (const selector of [
    '#student-space .favorites-list',
    '#student-space .favorite-item',
    '#student-space .favorite-item .btn-remove-fav'
  ]) assert.ok(css.includes(selector), 'missing favorites style: ' + selector);

  assert.ok(studentSpace.includes('class="favorites-list"'));
  assert.ok(studentSpace.includes('class="favorite-item"'));
  assert.ok(studentSpace.includes('class="btn-remove-fav"'));
  assert.ok(studentSpace.includes('function bindFavoritesPanel(panel)'));
  assert.ok(studentSpace.includes('window.GoSVTStudyFavorites.remove(path)'));
});

test('mistake review styling preserves the existing grouped review and answer classes', () => {
  for (const selector of [
    '#student-space .mistakes-list',
    '#student-space .mistake-quiz-group',
    '#student-space .mistake-item',
    '#student-space .mistake-answers',
    '#student-space .mistake-wrong',
    '#student-space .mistake-correct',
    '#student-space .btn-retry-mistakes'
  ]) assert.ok(css.includes(selector), 'missing mistake review style: ' + selector);

  for (const marker of [
    'class="mistakes-list"',
    'class="mistake-quiz-group"',
    'class="mistake-item"',
    'class="mistake-answers"',
    'class="mistake-wrong"',
    'class="mistake-correct"',
    'function retryMistakes(quizId)'
  ]) assert.ok(studentSpace.includes(marker), 'existing review markup/logic missing: ' + marker);
});

test('responsive layout, keyboard focus and reduced-motion support are included', () => {
  assert.match(css, /@media\s*\(max-width:\s*640px\)/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
});
