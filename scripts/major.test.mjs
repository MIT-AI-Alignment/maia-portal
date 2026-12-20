import assert from 'node:assert/strict';
import test from 'node:test';
import { majorLabel } from '../src/lib/portal/courses.ts';
import { yearLabel } from '../src/lib/portal/studies.ts';

test('a major is shown as its course numbers', () => {
	assert.equal(majorLabel('18 + 6-4, Mathematics + AI and Decision Making'), '18 + 6-4');
	assert.equal(majorLabel('6-4 and 18'), '6-4 + 18');
	assert.equal(majorLabel('Computation and Cognition (6-9)'), '6-9');
	assert.equal(majorLabel('18C'), '18-C');
	assert.equal(majorLabel('Math and CS'), '18 + 6-3');
	assert.equal(majorLabel('AI and Decision Making'), '6-4');
});

test('a major that names no course, and numbers that are not courses, are left as written', () => {
	assert.equal(majorLabel('Operations Research'), 'Operations Research');
	assert.equal(majorLabel('MBA'), 'MBA');
	assert.equal(majorLabel('Applied ethics (Duke University 2027 class)'), 'Applied ethics (Duke University 2027 class)');
});

test('undergraduates are shown by class', () => {
	assert.equal(yearLabel("Bachelor's 2028"), 'Class of 2028');
	assert.equal(yearLabel('PhD'), 'PhD');
	assert.equal(yearLabel('MEng 2027'), 'MEng 2027');
});
