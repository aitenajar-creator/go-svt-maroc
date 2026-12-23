'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'premium-experience.css'), 'utf8');

test('homepage command center exposes only existing learning destinations', () => {
  const command = html.match(/<section class="gs-home-command"[\s\S]*?<\/section>/);
  assert.ok(command, 'homepage command center should exist');
  for (const id of ['cours', 'exercices', 'examens', 'quiz']) {
    assert.match(command[0], new RegExp('href="#' + id + '"'));
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  assert.match(command[0], /href="\/mobile-app\.html"/);
  assert.match(command[0], /href="\/platform\.html"/);
});

test('homepage command center provides responsive, accessible and reduced-motion styling', () => {
  assert.match(html, /aria-labelledby="gs-home-command-title"/);
  assert.match(css, /\.gs-command-grid\s*\{[^}]*grid-template-columns:\s*repeat\(3/);
  assert.match(css, /@media\s*\(max-width:\s*900px\)/);
  assert.match(css, /@media\s*\(max-width:\s*560px\)/);
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  assert.match(css, /html\.gs-dark \.gs-home-command/);
});
