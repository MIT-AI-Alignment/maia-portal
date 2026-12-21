import assert from 'node:assert/strict';
import test from 'node:test';
import { beforeTheirTime } from '../src/lib/portal/applicantPast.ts';
import { ACTIONS } from '../src/lib/portal/actions.ts';
import { classOf, gradTermOf, plainYear, studiesLine, studiesOf, studyFields } from '../src/lib/portal/studies.ts';

// Started in fall 2025 and finishes in three years.
const early = { 'Degree Type': 'Bachelors', 'Class Year': 2029, 'Expected Grad Year': 2028 };

test('someone finishing early keeps their class, and the graduation year is said beside it', () => {
	const person = studiesOf(early);
	assert.deepEqual(person, { year: "Bachelor's 2029", gradYear: 2028 });
	assert.equal(studiesLine(person), 'Class of 2029, expected May 2028');
	assert.equal(studiesLine({ year: "Bachelor's 2029", gradYear: 2029 }), 'Class of 2029, expected May 2029');
	assert.equal(studiesLine({ year: 'MEng 2027' }), 'MEng, expected May 2027');
	assert.equal(studiesLine({ year: 'Not at MIT' }), '');
	assert.deepEqual(studyFields(person.year, person.gradYear), early, 'and goes back to MAIA People unchanged');
});

test('a record with no Class Year yet, and degrees that have none', () => {
	assert.deepEqual(studiesOf({ 'Degree Type': 'Bachelors', 'Expected Grad Year': 2028 }), { year: "Bachelor's 2028", gradYear: 2028 });
	assert.deepEqual(studiesOf({ 'Degree Type': 'MEng', 'Expected Grad Year': 2027 }), { year: 'MEng 2027', gradYear: null });
	assert.deepEqual(studiesOf({}), { year: '', gradYear: null });
	assert.equal(plainYear('Bachelors 2028'), "Bachelor's 2028");
	assert.equal(classOf('MEng 2027'), '', 'a graduate student is in no class');
	assert.deepEqual(studyFields('MEng 2027'), { 'Degree Type': 'MEng', 'Expected Grad Year': 2027 }, 'and their old Class Year is left alone');
	assert.equal(studyFields('Alum'), undefined);
});

test('when someone could first have met MAIA goes by their class', () => {
	// Class of 2029 starts in fall 2025, whenever they finish.
	assert.ok(beforeTheirTime(early, 'SP25'));
	assert.equal(beforeTheirTime(early, 'SU25'), undefined);
	// Finishing a year late does not hide their own first year.
	assert.equal(beforeTheirTime({ ...early, 'Expected Grad Year': 2030 }, 'FA25'), undefined);
});

test('a profile saves the graduation year for undergraduates only', () => {
	const me = { id: 'x', name: 'X', year: "Bachelor's 2029", course: '6-3' };
	const save = patch => ACTIONS.updateProfile({ d: { people: [me] }, me }, { name: 'X', year: me.year, course: '6-3', ...patch }).people[0].gradYear;
	assert.equal(save({ gradYear: 2028 }), 2028);
	assert.equal(save({}), 2029, 'the class year until they say otherwise');
	assert.equal(save({ gradYear: 1999 }), 2029);
	assert.equal(save({ year: 'PhD', gradYear: null }), undefined);
});

test('finishing a semester early is December of the year before, and goes back to MAIA People', () => {
	assert.equal(studiesLine({ year: "Bachelor's 2028", gradYear: 2027, gradTerm: 'December' }), 'Class of 2028, expected Dec 2027');
	assert.deepEqual(studyFields("Bachelor's 2028", 2027, 'December'), { 'Degree Type': 'Bachelors', 'Class Year': 2028, 'Expected Grad Year': 2027, 'Expected Grad Term': 'December' });
	assert.equal(gradTermOf({ 'Degree Type': 'Bachelors', 'Expected Grad Term': 'December' }), 'December');
	assert.equal(gradTermOf({ 'Degree Type': 'PhD', 'Expected Grad Term': 'December' }), null);
	const me = { id: 'x', name: 'X', year: "Bachelor's 2028", course: '6-3' };
	const after = ACTIONS.updateProfile({ d: { people: [me] }, me }, { name: 'X', year: me.year, course: '6-3', gradYear: 2027, gradTerm: 'December' }).people[0];
	assert.equal(after.gradTerm, 'December');
});
