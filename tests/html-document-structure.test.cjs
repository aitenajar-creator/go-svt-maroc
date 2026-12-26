'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const EXCLUDED_DIRS = new Set([
  '.git', 'node_modules', 'design-upgrade-v2', 'test-results',
  'playwright-report', '_site', '.jekyll-cache'
]);

function collectHtmlDocuments(directory) {
  const documents = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!EXCLUDED_DIRS.has(entry.name) && !entry.name.startsWith('.')) {
        documents.push(...collectHtmlDocuments(path.join(directory, entry.name)));
      }
      continue;
    }
    if (entry.isFile() && entry.name.toLowerCase().endsWith('.html')) {
      documents.push(path.join(directory, entry.name));
    }
  }
  return documents;
}

test('published HTML documents have a closed non-empty title inside a valid head', () => {
  const documents = collectHtmlDocuments(ROOT);
  const checked = [];

  for (const file of documents) {
    const source = fs.readFileSync(file, 'utf8');
    if (!/<html\\b/i.test(source)) continue; // Ignore plain verification tokens and HTML fragments.

    const relative = path.relative(ROOT, file).replace(/\\\\/g, '/');
    const head = source.match(/<head\\b[^>]*>([\\s\\S]*?)<\\/head\\s*>/i);
    assert.ok(head, relative + ' must close its head before the body');

    const titleOpen = [...head[1].matchAll(/<title\\b[^>]*>/gi)].length;
    const titleClose = [...head[1].matchAll(/<\\/title\\s*>/gi)].length;
    assert.equal(titleOpen, 1, relative + ' must contain exactly one title start tag in head');
    assert.equal(titleClose, 1, relative + ' must contain exactly one closing title tag in head');

    const title = head[1].match(/<title\\b[^>]*>([\\s\\S]*?)<\\/title\\s*>/i)?.[1]?.trim();
    assert.ok(title, relative + ' must have a non-empty document title');

    const headEnd = source.search(/<\\/head\\s*>/i);
    const bodyStart = source.search(/<body\\b/i);
    assert.ok(bodyStart > headEnd, relative + ' must start body after the closed head');
    checked.push(relative);
  }

  assert.ok(checked.length >= 25, 'The document-structure audit should cover the active site HTML pages');
});
