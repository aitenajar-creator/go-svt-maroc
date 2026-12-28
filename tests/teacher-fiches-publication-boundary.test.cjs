'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('teacher-only static fiches are excluded from public Pages and its manifest', () => {
  const config = read('_config.yml');
  const workflow = read('.github/workflows/validate-site.yml');
  const validator = read('scripts/check-site.py');
  assert.match(config, /^  - fiches$/m);
  assert.match(workflow, /content_dirs = \["cours", "exercices", "examens", "ressources", "divers"\]/);
  assert.doesNotMatch(workflow, /content_dirs = \[[^\]]*fiches/);
  assert.match(validator, /Built Pages artifact must not contain the teacher-only fiches\//);
  assert.match(validator, /Built Pages manifest must not expose the teacher-only fiches\//);
});

test('public fiches section directs teachers to the authenticated teacher library', () => {
  const html = read('index.html');
  const start = html.indexOf('<section id="fiches"');
  const end = html.indexOf('<!-- Résumés -->', start);
  assert.ok(start >= 0 && end > start);
  const section = html.slice(start, end);
  assert.match(section, /الجذاذات المهنية مخصصة للأستاذ/);
  assert.match(section, /href="#student-space"/);
  assert.doesNotMatch(section, /id="fiches-content"/);
  assert.ok(html.includes('script.js?v=20261228-summary-audience-routing-v1'));
});

test('learner summaries keep their own public section and are never aliased to fiches', () => {
  const script = read('script.js');
  assert.doesNotMatch(script, /item\.category === 'resumes' \? 'fiches'/);
  assert.match(script, /const category = item\.category;/);
  assert.match(script, /\['cours','exercices','examens','fiches','resumes'\]\.includes\(category\)/);
});
