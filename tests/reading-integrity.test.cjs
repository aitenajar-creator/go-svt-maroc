'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {source} = require('./helpers.cjs');

test('lesson reader reveals structural roots without exposing authored hidden answers', () => {
  const code = source('lesson-reader.js');
  assert.doesNotMatch(code, /doc\.querySelectorAll\('\[hidden\], \[aria-hidden="true"\]'\)/,
    'the reader must not globally strip hidden or aria-hidden from every authored element');
  assert.doesNotMatch(code, /body \*\{visibility:visible!important;opacity:1!important\}/,
    'the reader must not force every authored element visible');
  assert.doesNotMatch(code, /\[hidden\]\{display:block!important/,
    'the reader stylesheet must not force hidden quiz answers to display');
  assert.doesNotMatch(code, /body \[style\*="display:none"\]\{display:block!important\}/,
    'inline hidden answers must remain hidden');
  assert.match(code, /const revealRoot=el=>/);
  assert.match(code, /answer\|solution\|correction\|reponse\|réponse\|feedback\|quiz\|question\|hint/i,
    'answer-like containers must be excluded from forced reveal');
  assert.match(code, /doc\.querySelectorAll\('main,article,#content,#lesson-content,\.content,\.lesson-content,\.course-content,\.lesson-body,\.course-body'\)\.forEach\(revealRoot\)/);
  assert.match(code, /main:not\(\[class\*="answer"\]\):not\(\[class\*="solution"\]\):not\(\[class\*="correction"\]\):not\(\[class\*="feedback"\]\)/);
  assert.match(code, /d\.body\.querySelectorAll\('main,article,#content,#lesson-content,\.content,\.lesson-content,\.course-content,\.lesson-body,\.course-body'\)/);
  assert.doesNotMatch(code, /querySelectorAll\('main,article,section,header,footer,div,figure,table,ul,ol,p,h1,h2,h3,h4'\)/);
});

test('lesson reader pages bust cached script versions after the sanitizer change', () => {
  assert.match(source('lesson-reader.html'), /lesson-reader\.js\?v=20261230-reading-integrity-v1/);
  assert.match(source('lesson-reader-bootstrap.js'), /lesson-reader\.js\?v=20261230-reading-integrity-v1/);
});
