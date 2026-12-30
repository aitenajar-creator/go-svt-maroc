'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {root, source} = require('./helpers.cjs');

const INTERNAL_DOCS = [
  'docs',
  'AUDIT_REPORT_FINAL.md',
  'VERSION_7_AUDIT.md',
  'phase3-changes.patch',
  'TEST_REPORT_STUDENT_SPACE.md',
  'DELIVERY_STUDENT_SPACE.md',
  'GO_SVT_STUDENT_SPACE_V8_AR.md'
];

test('internal audit and planning documents are excluded from the public Pages artifact', () => {
  const config = source('_config.yml');
  for (const entry of INTERNAL_DOCS) {
    assert.match(config, new RegExp('^  - ' + entry.replace('.', '\\.') + '$', 'm'), entry + ' must be excluded from Jekyll output');
  }
  const validator = source('scripts/check-site.py');
  assert.match(validator, /PRIVATE_ARTIFACT_DIRS = \("docs"/);
  assert.match(validator, /PRIVATE_ARTIFACT_FILES = \([\s\S]*"AUDIT_REPORT_FINAL\.md"/);
});

test('built artifact validation fails when internal documents leak into Pages output', () => {
  const parent = path.join(root, 'test-results');
  fs.mkdirSync(parent, {recursive: true});
  const dir = fs.mkdtempSync(path.join(parent, 'artifact-'));
  try {
    fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><html lang="ar"><head><title>Fixture</title></head><body></body></html>');
    fs.writeFileSync(path.join(dir, 'sitemap.xml'), '<?xml version="1.0"?><urlset></urlset>');
    fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({tree: {}, excluded_from_public_manifest: ['fiches']}));
    fs.mkdirSync(path.join(dir, 'docs'));
    fs.writeFileSync(path.join(dir, 'docs', 'internal-plan.md'), 'internal');
    fs.writeFileSync(path.join(dir, 'AUDIT_REPORT_FINAL.md'), 'internal');
    const result = spawnSync('python3', ['-B', path.join(root, 'scripts/check-site.py'), dir, '--built'], {encoding: 'utf8'});
    assert.notEqual(result.status, 0, 'leaking internal documents must fail the built artifact check');
    const output = (result.stdout || '') + (result.stderr || '');
    assert.match(output, /Built Pages artifact must not contain the private docs\/ directory/);
    assert.match(output, /Built Pages artifact must not contain the private file AUDIT_REPORT_FINAL\.md/);
  } finally {
    fs.rmSync(dir, {recursive: true, force: true});
  }
});
