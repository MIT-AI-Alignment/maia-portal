// What fellows, members and affiliates have on the portal while the rest is closed to them (src/lib/portal/opening.ts).
import assert from 'node:assert/strict';
import test from 'node:test';
import { ACTIONS, ids } from '../src/lib/portal/actions.ts';
import { addsEvents } from '../src/lib/portal/events.ts';
import { FORMS, formsFor } from '../src/lib/portal/forms.ts';
import { notices } from '../src/lib/portal/notices.ts';
import { narrow } from '../src/lib/portal/askAtlas.ts';
import { reminders } from '../src/lib/portal/atlas.ts';
import { mailings } from '../src/lib/portal/invites.ts';
import { seesMeetings, showsMeeting } from '../src/lib/portal/meetings.ts';
import { duties } from '../src/lib/portal/duties.ts';
import { spaceFor } from '../src/lib/portal/welcome.ts';
import { PROJECTS_OPEN, formClosed, handbookOpen, insider, notOpen } from '../src/lib/portal/opening.ts';
import { PORTAL_FORMS } from '../src/lib/portal/portalForms.ts';
import { helpForm, listsProject } from '../src/lib/portal/projects.ts';
import { seed } from '../src/lib/portal/seed.ts';
import { view } from '../src/lib/server/portal/view.ts';

const base = seed();
const of = role => base.people.find(p => p.role === role && !p.titles?.includes('Operations') && p.active !== false && !p.alum);
const plain = { ...of('organizer'), titles: [] };
const outside = {
	fellow: of('fellow'), member: of('member'), 'past member': { ...of('member'), active: false },
	'past organizer': { ...plain, active: false }, 'alum organizer': { ...plain, alum: true }
};
const project = base.projects.find(p => p.status === 'active' && !p.tool && p.leadIds.length);
const program = base.projects.find(p => p.tool === 'activity') ?? { ...project, id: 'reading-group', name: 'Reading group', tool: 'activity', leadIds: [], contributorIds: [] };
/** With this person leading the project and taking part in a program, so that nothing depends on not being on one. */
const world = me => ({
	...base, people: [...base.people.filter(p => p.id !== me.id), me],
	projects: [
		...base.projects.filter(p => ![project.id, program.id].includes(p.id)),
		{ ...project, leadIds: [...project.leadIds, me.id], requestIds: [of('exec').id], createdAt: '2026-01-01T00:00:00Z', facts: { slack: 'team-x', slackId: 'C0SECRET', drive: 'https://drive.google.com/SECRET' }, log: [{ id: 'one', authorId: me.id, date: '2026-01-02', hours: 2, text: 'SECRET WORK' }] },
		{ ...program, contributorIds: [...program.contributorIds, me.id], facts: { slack: 'team-y', slackId: 'C0SECRET' } }
	],
	hearts: { [`log:${project.id}/one`]: [me.id] }
});

test('organizers and exec have every page; a past organizer, a member and a fellow do not', () => {
	for (const role of ['organizer', 'exec']) assert.ok(insider(of(role)) && !['/portal/people/', `/portal/projects/${project.id}/`].some(path => notOpen(of(role), path)));
	assert.ok(insider({ ...of('exec'), active: false }), 'exec on leave stay exec');
	for (const [who, me] of Object.entries(outside)) {
		for (const path of ['/portal/forum/a-post/', '/portal/people/', '/portal/meet/', '/portal/programs/', `/portal/projects/${project.id}/`]) assert.ok(notOpen(me, path), `${who} ${path}`);
		for (const path of ['/portal/', '/portal/events/?tab=checkin&event=e-one', '/portal/forum/', '/portal/projects/', '/portal/aisf/', '/portal/account/']) assert.ok(!notOpen(me, path), `${who} ${path}`);
	}
	assert.ok(!notOpen(null, '/portal/people/'));
});

test('they are sent no project, even one they lead, and a program they took part in only by name', () => {
	assert.equal(PROJECTS_OPEN, false);
	for (const [who, me] of Object.entries(outside)) {
		const d = world(me), seen = view(d, me);
		assert.deepEqual(seen.projects.map(p => p.id), [program.id], who);
		assert.deepEqual([seen.projects[0].name, seen.projects[0].contributorIds, seen.projects[0].leadIds], [program.name, [me.id], []], who);
		assert.ok(!/SECRET/.test(JSON.stringify(seen)), who);
		// Their own history still names the project, and nothing more of it.
		const line = seen.people.find(p => p.id === me.id).wasOn.find(item => item.id === project.id);
		assert.deepEqual([line.name, line.place, Object.keys(line).sort()], [project.name, 'Lead', ['icon', 'id', 'name', 'place', 'term']], who);
		assert.ok(!seen.people.some(p => p.id !== me.id && p.wasOn), who);
		assert.ok(!Object.keys(seen.hearts).some(on => on.startsWith('log:')), who);
		const ctx = { d, me, uid: ids('n'), now: () => '2026-12-23T12:00:00Z' };
		assert.equal(ACTIONS.logUpdate(ctx, project.id, { date: '2026-12-20', hours: 1, text: 'Hi' }), undefined, who);
		assert.equal(ACTIONS.askToJoin({ ...ctx, d: base }, project.id), undefined, who);
		assert.ok(!notices(d, me).some(n => n.href.startsWith('/portal/projects/')), who);
	}
	const me = outside.member;
	assert.equal(addsEvents(world(me), me), false);
	assert.ok(view(world(plain), plain).projects.length > 1);
});

test('Events is closed to them except the check-in of an event, and nothing sends them there', () => {
	const now = new Date();
	const event = { id: 'e-soon', title: 'Dinner', kind: 'social', source: 'portal', audience: 'everyone', start: new Date(now.getTime() + 36e5).toISOString() };
	const soon = me => duties({ ...base, people: [...base.people.filter(p => p.id !== me.id), me], events: [event], rsvps: { 'e-soon': [me.id] } }, me, [], now).find(duty => duty.id === 'e-soon').href;
	for (const [who, me] of Object.entries(outside)) {
		for (const path of ['/portal/events', '/portal/events/', '/portal/events/?tab=past', '/portal/events/?comments=e-one#top']) assert.ok(notOpen(me, path), `${who} ${path}`);
		assert.equal(soon(me), '/portal/', who);
	}
	for (const role of ['organizer', 'exec']) assert.ok(!notOpen(of(role), '/portal/events/') && soon(of(role)) === '/portal/events/', role);
});

test('nothing links them to the handbook, and organizers and exec keep it', () => {
	const linked = (person, path) => spaceFor({ ...base, people: [...base.people.filter(p => p.id !== person.id), person] }, person, new URL(`http://portal.test${path}`))?.places.some(place => place.title === 'Handbook');
	for (const me of Object.values(outside)) {
		assert.ok(!handbookOpen(me));
		assert.ok(!linked({ ...me, cohortId: base.cohorts[0].id }, '/portal/aisf/') && !linked(me, '/portal/meetings/'));
	}
	for (const role of ['organizer', 'exec']) assert.ok(handbookOpen(of(role)), role);
	assert.ok(linked(of('exec'), '/portal/meetings/'));
	assert.ok(!handbookOpen(null), 'signed out');
});

test('they have only Portal support and Feedback; organizers and exec keep every form', () => {
	for (const [who, me] of Object.entries(outside)) {
		assert.deepEqual(formsFor(me).map(form => form.id), ['support', 'feedback'], who);
		for (const id of Object.keys(PORTAL_FORMS)) assert.equal(formClosed(me, id), !['support', 'feedback'].includes(id), `${who} ${id}`);
	}
	for (const role of ['organizer', 'exec']) assert.equal(formsFor(of(role)).length, FORMS.length);
	assert.ok(FORMS.every(form => PORTAL_FORMS[form.id] && (!form.url.startsWith('/') || form.url === `/portal/forms/${form.id}/`)));
	assert.ok(!formClosed(null, 'support'), 'signed out');
});

test('once projects open, they are listed the live ones, and Ask to join carries the project to the form', () => {
	for (const me of Object.values(outside)) {
		assert.ok(listsProject(project, me, true) && !listsProject(project, me, false));
		for (const shut of [{ visibility: 'exec' }, { visibility: 'private' }, { status: 'closed' }, { status: 'proposed' }, { tool: 'activity' }]) assert.ok(!listsProject({ ...project, ...shut }, me, true));
	}
	assert.equal(helpForm(project), `/portal/forms/organizing/?project=${project.id}`);
});

test('member meetings are for exec alone: nobody else is sent, told of or able to change one', () => {
	const now = new Date('2030-01-05T01:00:00Z');
	const everyone = { ...outside, organizer: plain, 'someone in Operations': { ...plain, titles: ['Operations'] } };
	for (const [who, me] of Object.entries({ ...everyone, exec: of('exec') })) {
		const exec = who === 'exec';
		// This person added the meeting, is signed up for it, on its project, and was checked in at an earlier one.
		const meeting = (id, start) => ({ id, title: 'SECRET reading', kind: 'meeting', source: 'portal', audience: 'members', start, createdBy: me.id, projectId: project.id, invite: true,
			sections: [{ id: 's', name: 'Office', place: 'office' }], signups: [{ personId: me.id, sectionId: 's', at: '1' }] });
		const d = {
			...world(me), events: [meeting('mm-soon', '2030-01-06T00:00:00Z'), meeting('mm-past', '2030-01-04T23:00:00Z')],
			rsvps: { 'mm-soon': [me.id] }, checkins: { 'mm-past': [me.id], 'absent:mm-past': [of('fellow').id] },
			feedback: [{ id: 'f1', eventId: 'mm-past', text: 'SECRET comment', at: '2030-01-05' }]
		};
		const seen = view(d, me);
		assert.equal(seen.events.length, exec ? 2 : 0, who);
		assert.equal(/SECRET (reading|comment)|mm-(soon|past)/.test(JSON.stringify(seen)), exec, who);
		assert.equal(seesMeetings(me), exec, who);
		assert.equal(notOpen(me, '/portal/meetings/?view=operations'), !exec, who);
		assert.equal(spaceFor(d, me, new URL('http://portal.test/portal/meetings/')) !== null, exec, who);
		// What Atlas sends by itself.
		assert.equal(reminders(d, now, person => view(d, person), new Set(['waiting:mm-soon:' + me.id])).some(r => r.personId === me.id && /SECRET/.test(r.text)), exec, who);
		// One on a MAIA calendar, which reaches the bell and Home beside the portal's own.
		const listed = { id: 'cal', title: 'MAIA Member Meeting: chips', source: 'calendar', audience: 'everyone', start: '2030-01-06T00:00:00Z' };
		assert.equal(showsMeeting(listed, me), exec, who);
		assert.ok(!duties({ ...d, events: [] }, me, [listed], now).length || exec, who);
		const ctx = { d, me, uid: ids('n'), now: () => now.toISOString() };
		const draft = { title: 'Chips', kind: 'meeting', projectId: project.id, start: '2030-02-01T00:00:00Z', readings: [{ title: 'A paper' }] };
		for (const [name, ...args] of [['saveEvent', draft], ['saveEvent', { ...draft, id: 'mm-soon' }], ['removeEvent', 'mm-soon'], ['registerSection', 'mm-soon', null], ['toggleRsvp', 'mm-soon'], ['toggleCheckin', 'mm-soon', me.id], ['leaveFeedback', { event: { id: 'mm-past' } }, 'Good', false]]) {
			const did = ACTIONS[name](ctx, ...args);
			assert.equal(!!did && typeof did === 'object', exec, `${who} ${name}`);
		}
		// Nor by an invitation from the exec who marks one to send them.
		const sent = mailings({ ...d, events: [] }, { ...d, events: [d.events[0]] }, () => true, now.getTime()).map(mail => mail.person.role);
		assert.ok(sent.every(role => role === 'exec'), who);
	}
});

test('Atlas says nothing of member meetings in a channel others than exec read', () => {
	const exec = of('exec');
	const d = { ...base, events: [{ id: 'cal', title: 'Member Meeting: chips', source: 'calendar', audience: 'everyone', start: '2030-01-06T00:00:00Z' }, { id: 'talk', title: 'Talk', source: 'calendar', audience: 'everyone', start: '2030-01-06T00:00:00Z' }] };
	const kept = scope => narrow(d, exec, scope).events.map(event => event.id);
	assert.deepEqual([kept({ kind: 'public' }), kept({ kind: 'project', ids: [project.id], open: false })], [['talk'], ['talk']]);
	assert.deepEqual([kept({ kind: 'own' }), kept({ kind: 'exec' })], [['cal', 'talk'], ['cal', 'talk']]);
});
