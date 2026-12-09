const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('admin document ends cleanly and does not leak stylesheet declarations into page text', () => {
  const html = read('admin.html');
  assert.match(html.trimEnd(), /<\/body>\s*<\/html>$/);
  assert.doesNotMatch(html, /\/\* SVG icon sizing \*\//);
  assert.doesNotMatch(html, /\.security-note\s*\{/);
});

test('admin footer security lock icon has explicit compact sizing in the loaded stylesheet', () => {
  const html = read('admin.html');
  const css = read('admin.css');
  assert.match(html, /class="security-note"[^>]*><svg/);
  assert.match(html, /admin\.css/);
  assert.match(css, /\.security-note svg\s*\{[^}]*width:\s*15px[^}]*height:\s*15px/s);
  assert.match(css, /\.security-note\s*\{[^}]*display:\s*flex/s);
  assert.match(css, /\.stat-card span svg,\.heading-icon svg\s*\{[^}]*width:\s*25px/s);
});
