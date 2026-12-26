'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'site-header.css'), 'utf8');
const script = fs.readFileSync(path.join(root, 'script.js'), 'utf8');
const features = fs.readFileSync(path.join(root, 'features.js'), 'utf8');

test('public header groups destinations without removing existing routes', () => {
  const nav = html.match(/<nav id="primary-navigation"[\s\S]*?<\/nav>/);
  assert.ok(nav, 'primary navigation should exist');
  for (const href of [
    '#accueil', '#cours', '#exercices', '#examens', '#quiz', '#resumes',
    '#student-space', 'platform.html', '/mobile-app.html', '/laboratory.html',
    'teacher-public-library.html', 'teacher-community.html', '/professional-exam/',
    '/svt/', '#fiches', '#revision', '#documents', '#ressources', '#divers',
    '/education-updates.html', '#contact'
  ]) assert.ok(nav[0].includes('href="' + href + '"'), 'missing route ' + href);
  assert.equal((nav[0].match(/<li class="nav-more">/g) || []).length, 4);
  assert.match(nav[0], /aria-controls="nav-learning"/);
  assert.match(nav[0], /aria-controls="nav-platform"/);
  assert.match(nav[0], /aria-controls="nav-teachers"/);
  assert.match(nav[0], /aria-controls="nav-resources"/);
});

test('mobile navigation exposes and synchronizes its disclosure state', () => {
  assert.match(html, /<nav id="primary-navigation"[^>]*aria-label=/);
  assert.match(html, /class="mobile-menu-btn"[^>]*aria-controls="primary-navigation"[^>]*aria-expanded="false"/);
  assert.match(script, /function setMobileMenuOpen\(open\)/);
  assert.match(script, /button\.setAttribute\('aria-expanded', String\(isOpen\)\)/);
  assert.match(features, /setMobileMenuOpen\(false\)/);
  assert.match(features, /document\.querySelector\('\.gs-site-header \.mobile-menu-btn'\)\?\.focus\(\)/);
});

test('navigation styles support responsive layouts, dark mode, RTL-safe logical properties and reduced motion', () => {
  assert.match(css, /@media \(max-width: 1120px\)/);
  assert.match(css, /@media \(max-width: 768px\)/);
  assert.match(css, /@media \(max-width: 380px\)/);
  assert.match(css, /inset-inline-start/);
  assert.match(css, /html\.gs-dark \.gs-site-header/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /\.gs-site-header \.main-nav\.active\s*\{\s*display: block/);
});

test('grouped navigation closes on Escape and returns focus to its disclosure button', () => {
  assert.match(features, /document\.addEventListener\('keydown',[\s\S]*?e\.key !== 'Escape'[\s\S]*?button\?\.focus\(\)/);
  assert.match(features, /document\.addEventListener\('focusin'/);
});
