import assert from 'node:assert/strict';
import test from 'node:test';
import { majorLabel } from '../src/lib/portal/courses.ts';
import { graduates, yearLabel } from '../src/lib/portal/studies.ts';

test('a major is shown as its course numbers', () => {
	assert.equal(majorLabel('18 + 6-4, Mathematics + AI and Decision Making'), '18 + 6-4');
	assert.equal(majorLabel('6-4 and 18'), '6-4 + 18');
	assert.equal(majorLabel('Computation and Cognition (6-9)'), '6-9');
	assert.equal(majorLabel('18C'), '18-C');
	assert.equal(majorLabel('Math and CS'), '18 + 6-3');
	assert.equal(majorLabel('AI and Decision Making'), '6-4');
	assert.equal(majorLabel('math/compbio'), '18 + 6-7');
	assert.equal(majorLabel('6-3 and math'), '6-3 + 18');
});

test('a major that names no course, and numbers that are not courses, are left as written', () => {
	assert.equal(majorLabel('Operations Research'), 'Operations Research');
	assert.equal(majorLabel('MBA'), 'MBA');
	assert.equal(majorLabel('Applied ethics (Duke University 2027 class)'), 'Applied ethics (Duke University 2027 class)');
});

test('everyone is shown by class, with the degree for graduate students', () => {
	assert.equal(yearLabel("Bachelor's 2028"), 'Class of 2028');
	assert.equal(yearLabel('MEng 2027'), 'Class of 2027 (MEng)');
	assert.equal(yearLabel('PhD'), 'PhD');
});

test('graduation is the expected year, the class standing in when there is none', () => {
	assert.equal(graduates({ year: "Bachelor's 2029", gradYear: 2028 }), 'May 2028');
	assert.equal(graduates({ year: "Bachelor's 2029" }), 'May 2029');
	assert.equal(graduates({ year: 'PhD 2030' }), 'May 2030');
	assert.equal(graduates({ year: 'PhD' }), '');
	assert.equal(graduates({ year: "Bachelor's 2028", gradYear: 2027, gradTerm: 'December' }), 'Dec 2027');
});

test('the Community class column names the graduation month', async () => {
	const { classAndGraduation } = await import('../src/lib/portal/studies.ts');
	assert.equal(classAndGraduation({ year: "Bachelor's 2027" }), 'Class of 2027 (May)');
	assert.equal(classAndGraduation({ year: "Bachelor's 2028", gradYear: 2027, gradTerm: 'December' }), 'Class of 2028 (Dec 2027)');
	assert.equal(classAndGraduation({ year: "Bachelor's 2029", gradYear: 2028 }), 'Class of 2029 (May 2028)');
	assert.equal(classAndGraduation({ year: 'PhD 2028' }), 'Class of 2028 (PhD, May)');
	assert.equal(classAndGraduation({ year: 'PhD' }), 'PhD');
});
