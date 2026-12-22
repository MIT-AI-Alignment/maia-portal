// Run: node --experimental-strip-types --test scripts/organizing.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { channelName, opening, openingEmail } from '../src/lib/portal/organizing.ts';
import { NOT_SURE, PORTAL_FORMS, helpable, mayFill, problems, withProjects } from '../src/lib/portal/portalForms.ts';

const project = (id, more = {}) => ({ id, name: id, status: 'active', visibility: 'organizers', ...more });
const projects = [
	project('Socials'), project('AISF facilitation', { tool: 'aisf' }), project('Old', { status: 'closed' }), project('Idea', { status: 'proposed' }),
	project('Doing Good', { tool: 'activity' }), project('Secret', { visibility: 'exec' }), project('Private', { visibility: 'private' }), project('example-p')
];
const answers = { projects: `Socials\n${NOT_SURE}`, organizer: 'Maybe', note: 'I ran <events>\nbefore & after' };

test('only live projects everyone may see are offered', () => {
	assert.deepEqual(helpable(projects).map(p => p.name), ['AISF facilitation', 'Socials']);
	const form = withProjects(PORTAL_FORMS.organizing, projects);
	assert.deepEqual(problems(form, answers, '2026-12-22'), {});
	assert.ok(problems(form, { ...answers, projects: 'Secret' }, '2026-12-22').projects);
	assert.ok(problems(form, { ...answers, projects: '' }, '2026-12-22').projects);
	assert.equal(PORTAL_FORMS.organizing.fields[0].options.length, 1);
});
test('everyone signed in may send it', () => {
	for (const role of ['fellow', 'member', 'organizer', 'exec']) assert.ok(mayFill(PORTAL_FORMS.organizing, role));
	assert.ok(!mayFill(PORTAL_FORMS.organizing, undefined));
});
test('the first message shows the answers, with what they typed made safe', () => {
	const { text, blocks } = opening({ name: 'Sam Lee', slack: 'U1', about: 'Fellow' }, answers, name => (name === 'Socials' ? 'https://x/' : undefined));
	const all = JSON.stringify(blocks);
	assert.equal(text, 'Sam Lee wants to help with MAIA.');
	assert.ok(all.includes('<@U1>') && all.includes('<https://x/|Socials>') && all.includes('> I ran &lt;events&gt;') && !all.includes('not sure yet'));
	const long = opening({ name: 'S', slack: 'U1', about: '' }, { ...answers, projects: NOT_SURE, note: '&'.repeat(4000) }, () => undefined).blocks;
	assert.ok(JSON.stringify(long).includes('Not sure yet'));
	assert.ok(long.every(block => !block.text || block.text.text.length <= 3000));
});
test('the email and the channel name', () => {
	assert.match(openingEmail('Sam Lee', answers).text, /^Hi Sam,/);
	assert.equal(channelName('Zoë O’Neil-Ruiz'), 'organizing-zoe-o-neil-ruiz');
	assert.equal(channelName('Sam', 'aB3'), 'organizing-sam-ab3');
	assert.equal(channelName('李明'), 'organizing');
});
