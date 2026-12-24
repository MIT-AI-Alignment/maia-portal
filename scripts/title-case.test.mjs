import assert from 'node:assert/strict';
import test from 'node:test';
import { titleCase } from '../src/lib/portal/titleCase.ts';
import { programName } from '../src/lib/portal/applicantPast.ts';

test('a name comes out in title case', () => {
	for (const [typed, named] of [
		['Organizer meeting', 'Organizer Meeting'], ['setting up for rooftop social', 'Setting Up for Rooftop Social'], ['End-of-year rooftop social', 'End-of-Year Rooftop Social'],
		['1-1 (tabling follow-up)', '1-1 (Tabling Follow-Up)'], ['explainer: the US and China on AI', 'Explainer: The US and China on AI'], ['what to work on', 'What to Work On'],
		['discussion w/ a guest', 'Discussion w/ a Guest'], ['MAIA x CBAI mixer', 'MAIA x CBAI Mixer'], ['“misalign” your own model', '“Misalign” Your Own Model'], ["what's next", "What's Next"]
	]) assert.equal(titleCase(typed), named);
});

test('a name that is already right, an acronym and an address stay as they are', () => {
	for (const name of ['Workshop 2 (Nov 13-15)', 'AISF Hackathon', 'Set Up for Midway', 'iPhone Night', 'Notes from mitalignment.org Visit', 'Level 99 (Org Team Bonding)', 'SPAR Demo Day & Social with MAIA', '']) assert.equal(titleCase(name), name);
});

test('names from MAIA People are in title case, and the first organizer meeting of the fall says what it was', () => {
	assert.equal(programName('Workshop: Fall 2026 technical'), 'Technical Workshop');
	assert.equal(programName('Organizer Organizer meeting', 'FA26'), 'Fall Organizer Kickoff');
	assert.equal(programName('Organizer Organizer meeting', 'SP26'), 'Organizer Meeting');
});
