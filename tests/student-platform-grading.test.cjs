const test = require('node:test');
const assert = require('node:assert/strict');
const Domain = require('../student-platform-domain.js');

test('quiz grading counts only valid selected answers and preserves weighted points', () => {
  const questions = [
    { id: 'a', prompt: 'Q1', options: ['x', 'y'], answer: 1, points: 2 },
    { id: 'b', prompt: 'Q2', options: ['x', 'y'], answer: 0, points: 3 },
    { id: 'c', prompt: 'Q3', options: ['x', 'y'], answer: 1, points: 1 },
  ];
  const result = Domain.grade(questions, { a: 1, b: -1, c: 0 });
  assert.equal(result.score, 2);
  assert.equal(result.maximum, 6);
  assert.equal(result.answered, 2);
  assert.equal(result.percentage, 33);
  assert.deepEqual(result.feedback.map(item => item.selected), [1, null, 0]);
  assert.deepEqual(result.feedback.map(item => item.earned), [2, 0, 0]);
});

test('empty quiz answers are safely treated as unanswered', () => {
  const questions = [{ id: 'q1', options: ['A', 'B'], answer: 0, points: 1 }];
  const result = Domain.grade(questions, {});
  assert.equal(result.score, 0);
  assert.equal(result.answered, 0);
  assert.equal(result.percentage, 0);
  assert.equal(result.feedback[0].selected, null);
});

test('enzyme model peaks near 37 C and pH 7 and loses activity in extreme conditions', () => {
  const optimum = Domain.enzyme(37, 7, 100);
  assert.equal(optimum, 100);
  assert.ok(Domain.enzyme(37, 7, 60) > Domain.enzyme(37, 7, 10));
  assert.ok(Domain.enzyme(20, 7, 100) < optimum);
  assert.ok(Domain.enzyme(60, 7, 100) < optimum);
  assert.ok(Domain.enzyme(37, 2, 100) < optimum);
  assert.equal(Domain.enzyme(-10, 99, 999), 0);
});
