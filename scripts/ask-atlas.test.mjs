// What Atlas may say and change, by who asks and where (src/lib/portal/askAtlas.ts).
import assert from 'node:assert/strict';
import test from 'node:test';
import { seed } from '../src/lib/portal/seed.ts';
import { view } from '../src/lib/server/portal/view.ts';
import { answered, formLines, lookUp, narrow, propose, scopeOf, THINGS } from '../src/lib/portal/askAtlas.ts';
import { graphic, inWords, svg } from '../src/lib/portal/atlasGraphic.ts';
import { answeredWords, closingLinks, linkButtons, table, undashed } from '../src/lib/portal/atlasVoice.ts';

import { chart, chartSvg } from '../src/lib/portal/atlasChart.ts';
import { charted, counted } from '../src/lib/portal/atlasHistory.ts';
const ORIGIN = 'https://portal.example';
const now = new Date('2026-11-24T17:00:00Z');
const all = seed();
const exec = all.people.find(p => p.role === 'exec');
const fellow = all.people.find(p => p.role === 'fellow' && !all.membership.some(m => m.personId === p.id));
const project = all.projects.find(p => p.status === 'active' && !p.tool && p.contributorIds.length);
project.visibility = 'members';
const other = all.projects.find(p => p.status === 'active' && p.id !== project.id && !p.tool);
project.facts = { slack: 'team-one', slackId: 'C0000TEAM' };
project.pages = [...project.pages, { id: 'pl', title: 'Leads only', kind: 'notes', body: 'SECRET PLAN', leadsOnly: true, columns: [], rows: [] }];
const on = all.people.find(p => p.id === project.contributorIds[0]);

const DM = { id: 'D1', dm: true };
const EXEC = { id: 'C0BSKQU248H', name: 'exec-fall-26', private: true };
const TEAM = { id: 'C0000TEAM', name: 'team-one', private: true };
const GENERAL = { id: 'C2', name: 'general', private: false };
const ask = (person, channel, what, name) => {
	const scope = scopeOf(all, person, channel);
	return lookUp(narrow(view(all, person), person, scope), person, scope, { what, name }, ORIGIN, now);
};
const change = (person, channel, asked) => {
	const scope = scopeOf(all, person, channel);
	const full = view(all, person);
	return propose(all, full, narrow(full, person, scope), person, scope, asked, now);
};

test('only exec are answered for now', () => {
	assert.ok(answered(exec));
	for (const role of ['fellow', 'member', 'organizer']) assert.equal(answered(all.people.find(p => p.role === role)), false, role);
	assert.equal(answered(undefined), false);
});

test('where a question is asked decides what may be said', () => {
	assert.equal(scopeOf(all, fellow, DM).kind, 'own');
	assert.equal(scopeOf(all, exec, EXEC).kind, 'exec');
	assert.equal(scopeOf(all, fellow, EXEC).kind, 'public', 'only exec get exec answers in the exec channel');
	assert.equal(scopeOf(all, exec, { ...EXEC, private: false }).kind, 'public', 'a public channel is never exec');
	assert.equal(scopeOf(all, exec, { ...EXEC, id: 'G1' }).kind, 'public', 'a channel is known by its id, not its name');
	assert.deepEqual(scopeOf(all, exec, TEAM), { kind: 'project', ids: [project.id], open: false });
	assert.equal(scopeOf(all, exec, GENERAL).kind, 'public');
	assert.equal(scopeOf(all, undefined, TEAM).kind, 'public');
});

test('exec get the state of membership applications in their channel, and nobody gets it elsewhere', () => {
	const text = ask(exec, EXEC, 'membership_applications');
	assert.match(text, /Awaiting a decision: 4/);
	assert.match(text, /accepted 1, not accepted 1/);
	assert.match(text, /https:\/\/portal\.example\/portal\/membership\//);
	for (const channel of [TEAM, GENERAL]) assert.doesNotMatch(ask(exec, channel, 'membership_applications'), /\d/);
	assert.match(ask(exec, EXEC, 'membership_applications', 'Yuna'), /Accept/);
	assert.doesNotMatch(ask(fellow, DM, 'membership_applications'), /Awaiting a decision|Yuna/);
});

test('a project channel gives that project alone, without what is for its leads', () => {
	const text = ask(exec, TEAM, 'projects');
	assert.ok(text.includes(project.name));
	assert.ok(!text.includes('SECRET PLAN'));
	assert.ok(!ask(exec, TEAM, 'projects', other.name).includes(other.summary));
	assert.match(ask(exec, TEAM, 'aisf'), /not looked up/);
	assert.ok(!ask(exec, { ...TEAM, private: false }, 'projects').includes('Page "'), 'a public project channel gets no pages');
});

test('a public channel gets nothing but public events', () => {
	const seen = narrow(view(all, exec), exec, { kind: 'public' });
	for (const key of ['people', 'projects', 'membership', 'applications', 'register', 'forms', 'cohorts', 'thanks', 'meetings', 'posts']) assert.equal(seen[key].length, 0, key);
	assert.ok(seen.events.every(e => e.audience === 'everyone'));
});

test('hours are proposed for a project the asker is on, and refused otherwise', () => {
	const entry = { change: 'log_hours', project: project.name, hours: 2.5, date: '2026-11-23', text: 'Booked the room' };
	const made = change(on, DM, entry);
	assert.equal(made.name, 'logUpdate');
	assert.deepEqual(made.args, [project.id, { date: '2026-11-23', hours: 2.5, text: 'Booked the room' }]);
	assert.equal(change(on, TEAM, { ...entry, project: undefined }).name, 'logUpdate', 'the channel says which project');
	assert.equal(typeof change(on, TEAM, { ...entry, project: other.name }), 'string');
	assert.equal(typeof change(on, GENERAL, entry), 'string');
	assert.equal(typeof change(fellow, DM, entry), 'string');
	assert.equal(typeof change(on, DM, { ...entry, date: '2026-12-25' }), 'string', 'no future dates');
	assert.equal(typeof change(on, DM, { ...entry, hours: undefined }), 'string');
});

test('changes need the asker to be allowed to make them', () => {
	const add = { change: 'set_project_role', project: project.name, person: fellow.name, role: 'contributor' };
	assert.equal(change(exec, DM, add).name, 'setProjectRole');
	assert.equal(typeof change(on, DM, add), 'string', 'a contributor cannot add people');
	assert.equal(typeof change(fellow, DM, { change: 'mark_attendance', person: fellow.name, week: 1, status: 'present' }), 'string');
});

test('the forms are listed with their links and questions', () => {
	const text = formLines(ORIGIN);
	assert.match(text, /https:\/\/portal\.example\/portal\/forms\/reimbursement\/\n\s+It asks for: .*Receipts/);
	assert.match(text, /https:\/\/portal\.example\/portal\/forms\/travel\//);
});

test('the membership overview counts the past 7 days by day in Boston', () => {
	const one = all.membership[0];
	const kept = { at: one.at, reviews: one.reviews };
	Object.assign(one, { at: '2026-11-24', reviews: [{ by: exec.id, stance: 'Accept', at: '2026-11-18' }, { by: exec.id, stance: 'Accept', at: '2026-11-17' }] });
	const text = ask(exec, EXEC, 'membership_applications');
	Object.assign(one, kept);
	assert.match(text, /Past 7 days \(Nov 18/);
	assert.match(text, /Applications received: \d+, against \d+ in the 7 days before\. By day: Nov 18.* \d+, .*Nov 24.* [1-9]/);
	assert.match(text, /Exec reviews recorded: [1-9]/);
});

test('graphics are drawn only when there is something to compare', () => {
	const items = values => values.map((value, i) => ({ label: `Part <${i}>`, value }));
	const drawn = graphic({ kind: 'parts', title: 'Open & waiting', items: items([1, 0, 2]) });
	const picture = svg(drawn);
	assert.match(picture, /Part &lt;0&gt;/);
	assert.ok(!picture.includes('<0>') && !picture.includes('NaN'));
	assert.ok(Number(picture.match(/height="(\d+)" viewBox/)[1]) <= 70, 'a strip, not a poster');
	assert.deepEqual(graphic({ kind: 'compare', title: 'Hours', items: items([1, 3, 2]) }).items.map(item => item.value), [3, 2, 1]);
	assert.equal(inWords(drawn), 'Open & waiting: Part <0> 1, Part <1> 0, Part <2> 2');
	for (const bad of [{ kind: 'pie', title: 'x', items: items([1, 2]) }, { kind: 'parts', title: 'x', items: items([4, 0]) }, { kind: 'days', title: 'x', items: items([1, 2]) }, { kind: 'parts', title: 'x', items: items([1, NaN]) }, { kind: 'parts', title: 'x' }])
		assert.equal(typeof graphic(bad), 'string');
});

test('tables keep to what Slack takes', () => {
	assert.equal(table({ columns: ['a', 'b'], rows: [['1', ''], ['2', 'x'], ['3', 'y']] }).rows[1][1].text, '-');
	assert.equal(typeof table({ columns: ['a', 'b'], rows: [['1'], ['2'], ['3']] }), 'string');
});

test('buttons open full https addresses only', () => {
	const [first, second] = linkButtons([{ label: 'Review Applications', url: 'https://a.example/x/' }, { label: 'Open Airtable', url: 'https://b.example/y' }]);
	assert.equal(first.style, 'primary');
	assert.equal(second.style, undefined);
	for (const url of ['/portal/', 'http://a.example/', 'javascript:alert(1)']) assert.equal(typeof linkButtons([{ label: 'Go', url }]), 'string', url);
	assert.equal(typeof linkButtons([]), 'string');
});

test('a dash used as punctuation is sent as a comma', () => {
	assert.equal(undashed('*12 open* — the oldest from Sep 3—and 2 – maybe 3 -- late'), '*12 open*, the oldest from Sep 3, and 2, maybe 3, late');
	for (const kept of ['6 pm – 8 pm', 'Dec 5–6', '<https://a.example/x|Week 1 — Trends>', '`a -- b`', '• One\n• Two']) assert.equal(undashed(kept), kept);
});

const over = (person, channel, asked, at = now) => {
	const scope = scopeOf(all, person, channel);
	return lookUp(narrow(view(all, person), person, scope), person, scope, { what: 'over_time', ...asked }, ORIGIN, at);
};
test('counts over time cover everything on record, and only where the asker may see it', () => {
	const list = all.membership;
	const text = over(exec, EXEC, { measures: ['applications', 'exec_reviews'] });
	assert.match(text, new RegExp(`Applications, ${list.length} in all`));
	assert.match(over(exec, EXEC, { measures: ['applications'], by: 'term' }), /By term/);
	for (const [person, channel] of [[exec, TEAM], [exec, GENERAL], [fellow, DM]]) for (const measure of ['applications', 'accepted', 'exec_reviews', 'aisf_applications', 'aisf_attendance']) assert.doesNotMatch(over(person, channel, { measures: [measure] }), /in all/, measure);
	assert.match(over(exec, EXEC, { measures: ['applications'], from: 'last week' }), /YYYY-MM-DD/);
	assert.match(ask(exec, EXEC, 'membership_applications'), /By the month they came in: \d{4}-\d\d: \d+ received/);
});

test('days, weeks, months and terms each hold what fell in them', () => {
	const own = { ...all, membership: ['2026-08-24', '2026-08-31', '2026-09-06', '2026-11-23', '2026-11-24'].map((at, i) => ({ ...all.membership[0], id: `real${i}`, personId: undefined, at, reviews: [] })) };
	const count = (asked, at = now) => counted(own, exec, { kind: 'own' }, { measures: ['applications'], ...asked }, at);
	const weeks = count({});
	assert.equal(weeks.by, 'week');
	assert.deepEqual([weeks.labels[0], weeks.labels[1], weeks.labels.at(-1)], ['Aug 24', 'Aug 31', 'Nov 23']);
	assert.deepEqual([weeks.series[0].values[0], weeks.series[0].values[1], weeks.series[0].values.at(-1), weeks.open], [1, 2, 2, true]);
	assert.deepEqual(count({ by: 'month' }).series[0].values, [2, 1, 0, 2]);
	assert.deepEqual(count({ by: 'term' }), { by: 'term', labels: ["FA26"], series: [{ name: 'Applications', values: [5] }], first: '2026-08-24', open: true });
	assert.deepEqual(count({ by: 'term' }, new Date('2027-09-10T17:00:00Z')).labels, ["FA26", "IAP27", "SP27", "SU27", "FA27"]);
	assert.deepEqual(count({ from: '2026-11-22', to: '2026-11-24' }).series[0].values, [0, 1, 1]);
	assert.equal(count({ by: 'day' }).by, 'week', 'more days than fit are made weeks');
});

test('a graph is drawn whole, with its dates and every series', () => {
	const labels = Array.from({ length: 18 }, (_, i) => `Week ${i + 1}`);
	const asked = { kind: 'line', title: 'Applications <weekly>', labels, series: [{ name: 'Applications', values: labels.map((_, i) => i) }, { name: 'Reviews & notes', values: labels.map(() => 3) }], totals: true, open: true };
	for (const kind of ['line', 'bars', 'stacked']) {
		const picture = chartSvg(chart({ ...asked, kind }));
		assert.ok(!/NaN|Infinity|undefined/.test(picture), kind);
		assert.match(picture, /Reviews &amp; notes/);
		assert.match(picture, />Week 18</);
	}
	for (const bad of [{ ...asked, labels: ['a'] }, { ...asked, series: [{ name: 'a', values: [1] }] }, { ...asked, kind: 'pie' }, { ...asked, series: [{ name: 'a', values: labels.map(() => 0) }] }, {}]) assert.equal(typeof chart(bad), 'string');
});

test('every point on a graph has its number, and every label along the bottom is there', () => {
	const weeks = Array.from({ length: 8 }, (_, i) => `Week ${i + 1}`);
	const numbers = picture => [...picture.matchAll(/<text[^>]*font-weight="600"[^>]*>([\d.]+)%?</g)].map(one => Number(one[1]));
	const values = [92, 88, 81, 84, 76, 70, 73, 66];
	for (const kind of ['line', 'bars']) assert.deepEqual(numbers(chartSvg(chart({ kind, title: 'x', labels: weeks, unit: '%', series: [{ name: 'Attendance', values }] }))), values, kind);
	const two = [[5.4, 5.6, 5.2, 5.8, 5.5, 5.9, 5.7, 6], [6, 6.1, 5.9, 6.2, 6.3, 6.1, 6.4, 6.5]];
	assert.equal(numbers(chartSvg(chart({ kind: 'line', title: 'x', labels: weeks, outOf7: true, series: two.map((one, i) => ({ name: `Rating ${i}`, values: one })) }))).length, 16);
	const days = Array.from({ length: 62 }, (_, i) => `Day ${i + 1}`);
	const long = chartSvg(chart({ kind: 'line', title: 'x', labels: days, series: [{ name: 'a', values: days.map((_, i) => 100 + ((i * 37) % 90)) }] }));
	assert.equal(numbers(long).length, 62);
	for (const day of days) assert.ok(long.includes(`>${day}<`), day);
});

test('reviews from before the portal dated them are said to be unknown, not none', () => {
	const at = new Date('2026-12-21T17:00:00Z');
	const own = { ...all, membership: [{ ...all.membership[0], id: 'real', personId: undefined, at: '2026-11-02', reviews: [{ by: exec.id, stance: 'Accept', at: '2026-11-02' }, { by: 'x', stance: 'Accept', at: '2026-12-15' }] }] };
	const asked = { measures: ['applications', 'exec_reviews'] };
	const { labels, series } = counted(own, exec, { kind: 'own' }, asked, at);
	assert.equal(series[1].values[labels.indexOf('Nov 30')], null);
	assert.equal(series[1].values[labels.indexOf('Dec 7')], 0);
	assert.match(lookUp(own, exec, { kind: 'own' }, { what: 'over_time', ...asked }, ORIGIN, at), /Another 1 were given before/);
	for (const kind of ['line', 'bars', 'stacked']) assert.doesNotMatch(chartSvg(chart({ kind, title: 'x', labels, series })), /NaN|null/);
});

test('a curved line keeps to its values: never past a peak or under the axis', () => {
	const values = [0, 0, 9, 1, 0, 0, 30, 29, 0, 0, 4];
	const picture = chartSvg(chart({ kind: 'line', title: 'x', labels: values.map(String), series: [{ name: 'a', values }, { name: 'b', values: values.map(() => 0) }] }));
	const path = picture.match(/<path d="M([^"]+)" fill="none"/)[1];
	const [start, ...pieces] = path.split(' C').map(piece => piece.split(',').map(Number));
	let from = start[1];
	for (const [, a, , b, , to] of pieces) {
		for (const handle of [a, b]) assert.ok(handle >= Math.min(from, to) - 0.2 && handle <= Math.max(from, to) + 0.2, path);
		from = to;
	}
	assert.equal(pieces.length, values.length - 1);
});

test('a series that starts late says so, a lone point gets a dot, and no line crosses a gap', () => {
	const labels = ['Nov 23', 'Nov 30', 'Dec 7', 'Dec 14', 'This week'];
	const drawn = series => chartSvg(chart({ kind: 'line', title: 'x', labels, open: true, series }));
	const steady = { name: 'a', values: [3, 0, 0, 2, 0] };
	const late = drawn([steady, { name: 'Reviews', values: [null, null, 5, 9, 1] }]);
	assert.match(late, /Reviews since Dec 7/);
	assert.match(late, /Reviews: not known before Dec 7/);
	assert.doesNotMatch(drawn([steady, steady]), /not known| since /);
	assert.match(drawn([steady, { name: 'b', values: [null, null, 1, null, 4] }]), /<circle[^>]*r="3" fill="#1a93c4"/);
	assert.equal(drawn([{ name: 'b', values: [1, 2, null, 4, 3] }]).match(/<path[^>]*fill="none"/g).length, 2);
});

// Everything there is to look up, against everyone who might ask and everywhere they might ask it.
const facilitator = all.people.find(p => p.role === 'organizer' && all.cohorts.some(c => c.facilitatorIds.includes(p.id)) && !all.projects.some(one => ['aisf', 'applications'].includes(one.tool) && one.leadIds.includes(p.id)));
const own = all.cohorts.find(c => c.facilitatorIds.includes(facilitator.id));
const elsewhere = all.cohorts.find(c => !c.facilitatorIds.includes(facilitator.id) && all.forms.some(f => f.cohortId === c.id));
const INSIDE = ['aisf_ratings', 'aisf_fellows', 'aisf_applications', 'member_meetings', 'forum', 'meetups', 'admin'];

test('every look-up answers exec, and what is for exec or AISF is not said in other channels', () => {
	for (const what of THINGS.filter(one => one !== 'over_time')) {
		for (const channel of [DM, EXEC]) assert.ok(ask(exec, channel, what).length > 20, what);
	}
	for (const what of INSIDE) for (const channel of [TEAM, GENERAL]) for (const who of [exec, facilitator, fellow]) assert.doesNotMatch(ask(who, channel, what), /\d/, what);
	for (const what of ['hours', 'recent_activity']) assert.ok(!ask(exec, TEAM, what).includes(other.name), what);
	assert.match(ask(exec, GENERAL, 'hours'), /No hours/);
});

test('weekly ratings: averages from three answers up, comments without names, and facilitators get their own cohorts', () => {
	const text = ask(exec, DM, 'aisf_ratings', own.id);
	assert.match(text, /content \d\.\d, facilitation \d\.\d/);
	for (const one of all.people.filter(p => p.cohortId)) assert.ok(!text.includes(one.name), 'a fellow is named beside their ratings');
	assert.ok(!ask(facilitator, DM, 'aisf_ratings').includes(`- ${elsewhere.id} (`));
	assert.match(ask(facilitator, DM, 'aisf_ratings', elsewhere.id), /No cohort or facilitator/);
	assert.match(ask(fellow, DM, 'aisf_ratings'), /are for facilitators/);
	const two = { ...all, forms: all.forms.filter(f => f.cohortId === own.id && f.week === 1).slice(0, 2) };
	assert.match(lookUp(two, exec, { kind: 'own' }, { what: 'aisf_ratings', name: own.id, week: 1 }, ORIGIN, now), /content too few answers/);
});

test('ratings are graphed by AISF week on their own scale, and never on one with counts', () => {
	const scope = { kind: 'own' };
	const drawn = charted(view(all, exec), exec, scope, { title: 'x', measures: ['aisf_content', 'aisf_facilitation'], kind: 'bars' }, now);
	assert.equal(drawn.chart.kind, 'line');
	assert.equal(drawn.chart.labels[0], 'Week 1');
	assert.ok(drawn.chart.outOf7 && !drawn.chart.totals);
	assert.match(chartSvg(chart(drawn.chart)), />7</);
	assert.match(charted(view(all, exec), exec, scope, { title: 'x', measures: ['aisf_content', 'aisf_attendance'] }, now), /a graph each/);
	assert.deepEqual(charted(view(all, exec), exec, scope, { title: 'x', measures: ['aisf_attendance'] }, now).chart.labels, drawn.chart.labels);
	const theirs = view(all, facilitator);
	const mine = counted(theirs, facilitator, scope, { measures: ['aisf_content'] }, now).series[0].values[0];
	const alone = { ...theirs, forms: theirs.forms.filter(f => f.cohortId === own.id) };
	if (all.cohorts.filter(c => c.facilitatorIds.includes(facilitator.id)).length === 1) assert.equal(mine, counted(alone, facilitator, scope, { measures: ['aisf_content'] }, now).series[0].values[0]);
	assert.equal(typeof counted(view(all, fellow), fellow, scope, { measures: ['aisf_content'] }, now), 'string');
});

test('what is personal stays in a direct message, and what is for exec stays with exec', () => {
	const someone = { ...all.people.find(p => p.role === 'member'), name: 'Quill Testcase', phone: '617-555-0100', dietary: 'Halal', card: 'requested' };
	const db = { ...all, people: [...all.people.filter(p => p.id !== someone.id), someone], thanks: [{ id: 't', toId: exec.id, fromId: someone.id, text: 'SECRET THANKS', at: '2026-11-01' }] };
	const extra = { seen: { [someone.id]: '2026-11-20T12:00:00Z' } };
	const look = (who, channel, what, name) => { const scope = scopeOf(db, who, channel); return lookUp(narrow(view(db, who, false, true), who, scope), who, scope, { what, name }, ORIGIN, now, who.role === 'exec' ? extra : undefined); };
	assert.match(look(exec, DM, 'people', 'Quill'), /617-555-0100[\s\S]*Halal[\s\S]*November 20/);
	assert.doesNotMatch(look(exec, EXEC, 'people', 'Quill'), /617-555|Halal|Requested/);
	assert.doesNotMatch(look(facilitator, DM, 'people', 'Quill'), /Halal|Requested|Last on the portal/);
	assert.match(look(exec, DM, 'meetups'), /SECRET THANKS[^;]*no name given/);
	assert.doesNotMatch(look(exec, EXEC, 'meetups'), /SECRET THANKS|own one-on-ones/);
	assert.doesNotMatch(look(exec, EXEC, 'admin'), /Halal/);
	assert.match(look(facilitator, DM, 'admin'), /for exec and Operations/);
	assert.match(look(facilitator, DM, 'aisf_applications'), /for its directors/);
	assert.match(look(fellow, DM, 'forum'), /not open yet[\s\S]*Welcome to 2027, a forecast set/);
	assert.doesNotMatch(look(fellow, DM, 'forum'), /Posts:|Polls:|Forecasts members asked/);
	assert.match(look(fellow, DM, 'people'), /not open/);
});

test('links on their own at the end of a reply become buttons, and links in a sentence or a list stay', () => {
	assert.deepEqual(closingLinks('Week 5 was lowest.\n\n<https://a.example/x|See Ratings>\n[Open Form](https://b.example/y)'), { text: 'Week 5 was lowest.', buttons: [{ url: 'https://a.example/x', label: 'See Ratings' }, { label: 'Open Form', url: 'https://b.example/y' }] });
	for (const text of ['See <https://a.example/x|this>.', '<https://a.example/x|Only a link>', 'Two events:\n• <https://a.example/x|Dinner>']) assert.deepEqual(closingLinks(text), { text, buttons: [] });
});

test('once a change is confirmed, the reply no longer says it is waiting', () => {
	assert.equal(answeredWords('*1 hour* on Portal, "Debrief", is ready. Press Confirm to log it.'), '');
	assert.equal(answeredWords('Ana has asked to join.\nAdding them is *ready to confirm*.'), 'Ana has asked to join.');
	assert.equal(answeredWords('The room is 32-155. It is booked.'), 'The room is 32-155. It is booked.');
});
