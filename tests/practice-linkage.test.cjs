'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { source } = require('./helpers.cjs');

test('practice cards expose results, recommendations and a reverse link to the linked lesson', () => {
  const code = source('student-platform.js');
  const resultsStart = code.indexOf('function allResults(){');
  const resultsEnd = code.indexOf('function metrics(){', resultsStart);
  assert.ok(resultsStart >= 0 && resultsEnd > resultsStart, 'result helpers should be defined');
  const helpers = code.slice(resultsStart, resultsEnd);

  assert.match(helpers, /function quizSummary\(r,results\)/);
  assert.match(helpers, /needsReview:last!==null&&last<70/);
  assert.match(helpers, /function linkedCourseForQuiz\(r\)/);
  assert.match(helpers, /x\.type==='cours'&&x\.quiz_path===r\.path/);
  assert.match(helpers, /function recommendedQuiz\(\)/);
  assert.match(helpers, /if\(weakest\)return weakest/);
  assert.match(helpers, /if\(linked&&!summaries\.get\(linked\.id\)\.attempts\)return linked/);
  assert.match(helpers, /resourceId:source\?\.id\|\|x\.quizId/);
  assert.match(helpers, /resourceId:x\.resourceId\|\|resource\(x\.path\)\?\.id/);

  assert.match(code, /const results=allResults\(\),recId=recommendedQuiz\(\)\?\.id/);
  assert.match(code, /آخر نتيجة: '\+summary\.last\+'%<\/span><span>أفضل نتيجة: '\+summary\.best/);
  assert.match(code, /مرتبط بدرس: '\+E\(course\.title\)/);
  assert.match(code, /data-sp-action="open" data-id="'\+E\(course\.id\)\+'">فتح الدرس/);
  assert.match(code, /summary\.attempts\?'أعد التدريب':'ابدأ التدريب'/);
  assert.match(code, /rec\?'<span>مقترح الآن<\/span>'/);
  assert.match(code, /ابدأ التدريب المقترح/);
  assert.match(code, /راجع التدريب المرتبط/);
  assert.match(code, /أعد التدريب المرتبط/);
});
