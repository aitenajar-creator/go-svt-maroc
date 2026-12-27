'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const navigation = fs.readFileSync(path.join(root, 'navigation-system.css'), 'utf8');
const premium = fs.readFileSync(path.join(root, 'premium-experience.css'), 'utf8');

test('global header styling has one dedicated stylesheet owner', () => {
  for (const selector of [
    '.header{', '.header .container{', '.logo{', '.logo h1{', '.main-nav{',
    '.main-nav>ul{', '.header-actions{', '.lang-switcher{', '.mobile-menu-btn{'
  ]) {
    assert.ok(!premium.includes(selector), `premium stylesheet must not own global header selector ${selector}`);
  }
  assert.match(navigation, /\.header\s*\{[^}]*linear-gradient/);
  assert.match(navigation, /\.header \.logo\s*\{/);
  assert.match(navigation, /\.header \.main-nav\s*\{/);
  assert.match(navigation, /\.header \.lang-switcher\s*\{/);
  assert.match(premium, /\.tc-header\s*\{/);
});
