'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const script = fs.readFileSync(path.join(root, 'script.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

test('pedagogical sheets and summaries have distinct, accurate multilingual labels', () => {
  assert.match(script, /fiches:\s*\{\s*ar:\s*'الجذاذات',\s*fr:\s*'Fiches pédagogiques',\s*en:\s*'Pedagogical sheets'\s*\}/);
  assert.match(script, /resumes:\s*\{\s*ar:\s*'الملخصات',\s*fr:\s*'Résumés',\s*en:\s*'Summaries'\s*\}/);
  assert.match(html, /href="#fiches"[^>]*data-lang-ar="الجذاذات"/);
  assert.match(html, /href="#resumes"[^>]*data-lang-ar="الملخصات"/);
});
