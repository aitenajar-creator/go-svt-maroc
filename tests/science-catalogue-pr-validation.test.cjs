'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const workflow = fs.readFileSync(
  path.resolve(__dirname, '..', '.github', 'workflows', 'validate-site.yml'),
  'utf8'
).replace(/\r\n/g, '\n');

test('pull request validation skips the remote Commons catalogue but still creates a safe fallback', () => {
  const build = workflow.match(/- name: Build science media catalogue\n([\s\S]*?)(?=\n      - name:)/);
  assert.ok(build, 'science media catalogue build step should exist');
  assert.match(build[1], /if: github\.event_name != 'pull_request'/);
  const fallback = workflow.match(/- name: Ensure science media catalogue exists for validation\n([\s\S]*?)(?=\n      - name:)/);
  assert.ok(fallback, 'fallback step should exist');
  assert.match(fallback[1], /if: always\(\)/);
  assert.match(fallback[1], /"items": \{\}/);
});
