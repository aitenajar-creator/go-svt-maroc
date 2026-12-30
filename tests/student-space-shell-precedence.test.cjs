'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { root } = require('./helpers.cjs');

test('legacy student space does not overwrite a live modern student shell', () => {
  const code = fs.readFileSync(path.join(root, 'student-space.js'), 'utf8');
  assert.ok(code.includes("container.querySelector('.gs-learning-platform')"));
  assert.ok(code.includes('GoSVTStudentPlatform.canRender'));
  assert.match(code, /if \(activeProfile && activeProfile\.role === 'student' &&[\s\S]*?\.gs-learning-platform[\s\S]*?\.canRender\(activeProfile\)\) \{\s*return;\s*\}/);
});

test('laboratory language setup runs after all top-level constants are initialized', () => {
  const code = fs.readFileSync(path.join(root, 'laboratory.js'), 'utf8');
  const outcomes = code.indexOf('const rockPathOutcomes=');
  const initialSetLang = code.indexOf("setLang(['ar','fr','en'].includes(lang)?lang:'ar',false);");
  assert.ok(outcomes > 0, 'rock path outcomes are declared');
  assert.ok(initialSetLang > outcomes, 'initial language setup runs after rock path outcomes');
  assert.ok(initialSetLang > code.lastIndexOf('loadCommonsPhotos();') - 10, 'initial language setup is the final startup step');
  assert.ok(!code.includes("setLang(next,false);\n"), 'no duplicate startup call');
});
