'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

test('SEO sitemap has one authoritative generator and manifest updates cannot replace it', () => {
  const manifestWorkflow = fs.readFileSync(
    path.join(ROOT, '.github', 'workflows', 'update-manifest.yml'),
    'utf8'
  );
  const seoBuilder = fs.readFileSync(
    path.join(ROOT, '_tools', 'build_seo.py'),
    'utf8'
  );

  assert.match(manifestWorkflow, /git add manifest\.json\s*$/m,
    'manifest workflow must stage the content manifest');
  assert.doesNotMatch(manifestWorkflow, /git add[^\n]*sitemap\.xml/i,
    'manifest workflow must not stage or overwrite the SEO sitemap');
  assert.doesNotMatch(manifestWorkflow, /(?:open|write_text)\s*\([^\n]*sitemap\.xml/i,
    'manifest workflow must not write sitemap.xml');

  assert.match(seoBuilder, /build_sitemap\s*\(/,
    'SEO builder must retain the sitemap construction function');
  assert.match(seoBuilder, /sitemap\.xml['"]?\)\.write_text\(build_sitemap\(/,
    'SEO builder must remain the authoritative sitemap writer');
});
