// Builds the portal's data for a term from MAIA's own records and writes it to
// tmp/portal-data.json, ready for scripts/portal-load.mjs. Nothing here is
// committed: both inputs and the output hold real names and live under tmp/.
//
//   node --experimental-strip-types scripts/portal-import.mjs
//
// Inputs (all read-only):
//   tmp/airtable-raw.json   records of the term's AISF Airtable base, by table
//   tmp/slack-rosters.json  { organizers, members, membersGeneral }: [{ name, email }]
//   tmp/session-room-plan.json  optional: the AISF app's room bookings, for cohort rooms
//   src/lib/people.ts       the public organizer profiles, for who is on exec
//
// What it takes, and what it leaves behind:
//   people        accepted fellows, facilitators, organizers, members, exec
//   cohorts       the term's cohorts, with rooms from the session table
//   register      a weekly form counts as attending that week; nothing is marked absent
//   forms         the three ratings only, never what a fellow wrote
//   switches      make-up requests and reviewed cohort changes, without the reasons
//   applications  name, email, year, field, ML rating and decision only
// Events, jobs, one-on-ones, comments and forecasts start empty.
import { readFileSync, writeFileSync } from 'node:fs';

const read = path => JSON.parse(readFileSync(path, 'utf8'));
const raw = read('tmp/airtable-raw.json');
const slack = read('tmp/slack-rosters.json');
const COHORT_IDS = { // Airtable record → the cohort code used all term
	recK0JIk420SYYj9H: 'U01', recArNbDRduQg4uIR: 'U02', recOvAazfPHGwPL1J: 'U03', recUGAFMpUpm9UCqN: 'U04',
	recB8xBXO7fHFX1Nk: 'U05', recHpqiz4w75svBOi: 'U06', rectscLwRNghqbBCg: 'U07', reccWieF9ecVkqlWy: 'U08',
	recNUGNz1SiK70mu9: 'U09', recSmmyP0AdgIjJjN: 'U10', recFiCo03jlJbnGWD: 'U11',
	recVMamHxOmsmEB9c: 'G01', recuIC2jJNT14N2i0: 'G02', recm5H3XQUGjoaajc: 'G03'
};
const CAPACITY = 18; // Airtable has no capacity; this is the size of the largest cohort.
const DECISIONS = ['Accept', 'Advanced', 'Spring accept', 'Distance', 'Reapply'];

const mail = value => String(value ?? '').normalize('NFKC').trim().toLowerCase();
const nameKey = value => String(value ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
const clean = value => String(value ?? '').replace(/\s+/g, ' ').trim();
const RANK = { fellow: 0, member: 1, organizer: 2, exec: 3 };

// --- People ----------------------------------------------------------------------

const people = new Map(); // by email
const byName = new Map();
const taken = new Set();
function person(email, name, role, extra = {}) {
	const address = mail(email);
	if (!address || !clean(name)) return;
	let found = people.get(address) ?? byName.get(nameKey(name));
	if (!found) {
		let id = address.split('@')[0].replace(/[^a-z0-9._-]/g, '');
		while (taken.has(id)) id += '-2';
		taken.add(id);
		found = { id, name: clean(name), email: address, role, year: '', course: '', joined: '' };
		people.set(address, found);
	}
	// An MIT address is the one people sign in with, so it wins over a personal one.
	if (!found.email.endsWith('@mit.edu') && address.endsWith('@mit.edu')) {
		people.delete(found.email);
		found.email = address;
		people.set(address, found);
	}
	// Slack sometimes has only a first name; keep the fullest one seen.
	if (clean(name).split(' ').length > found.name.split(' ').length) found.name = clean(name);
	if (RANK[role] > RANK[found.role]) found.role = role;
	Object.assign(found, Object.fromEntries(Object.entries(extra).filter(([, value]) => value)));
	byName.set(nameKey(found.name), found);
	byName.set(nameKey(name), found);
	return found;
}

// Slack first: its addresses are the MIT ones. The member channels are shared with
// partner groups, so only MIT addresses there are taken as MAIA members.
for (const m of [...slack.members, ...slack.membersGeneral]) if (mail(m.email).endsWith('@mit.edu')) person(m.email, m.name, 'member');
for (const m of slack.organizers) person(m.email, m.name, 'organizer');

// Exec comes from the site's public profiles, matched to a roster entry by name.
const profiles = readFileSync('src/lib/people.ts', 'utf8').split(/\n\t'[a-z0-9-]+': \{/).slice(1);
const execs = [];
for (const block of profiles) {
	const field = key => block.match(new RegExp(`\\b${key}: '([^']*)'`))?.[1] ?? '';
	if (!/isExec: true/.test(block) || /isActive: false/.test(block)) continue;
	const address = field('mitEmail') || field('email');
	const known = byName.get(nameKey(field('name'))) ?? people.get(mail(address));
	const found = known ? person(known.email, field('name'), 'exec') : person(address, field('name'), 'exec');
	if (found && field('mitEmail')) person(field('mitEmail'), found.name, 'exec');
	if (found) execs.push(found.name + (known ? '' : ' (not in the Slack rosters; address from the site profile)'));
}

// Cohorts and their facilitators. Every facilitator is an organizer.
const facilitators = new Map(raw.facilitators.map(f => [f.id, f]));
const rooms = new Map();
for (const session of [...raw.sessions].sort((a, b) => String(a.fields['Starts at']).localeCompare(String(b.fields['Starts at'])))) {
	for (const id of session.fields.Cohort ?? []) if (session.fields.Room) rooms.set(id, clean(session.fields.Room));
}
try { // the booking plan fills in cohorts the session table has no room for
	for (const session of read('tmp/session-room-plan.json').sessions.sort((a, b) => a.start.localeCompare(b.start))) {
		const room = session.bookedRoom || session.proposedRoom;
		if (room && !raw.sessions.some(s => s.fields.Cohort?.includes(session.airtableCohortId))) rooms.set(session.airtableCohortId, room);
	}
} catch { /* no plan: those cohorts show no room */ }
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
function startTime(meeting) { // "Sat 11am–1pm" → { day: 6, time: "11:00" }
	const [, day, hour, minute = '00', early] = meeting.toLowerCase().match(/^(\w{3})\w*\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/) ?? [];
	const late = early ? early === 'pm' : Number(hour) < 9 || Number(hour) === 12; // "6–8pm", "12–2pm"
	const h = (Number(hour) % 12) + (late ? 12 : 0);
	return { day: DAYS.indexOf(day), time: `${String(h).padStart(2, '0')}:${minute}` };
}
// A facilitator with no address on file: the one person with that surname and a matching first initial.
function sameSurname(name) {
	const [first, last] = [nameKey(name).split(' ')[0], nameKey(name).split(' ').at(-1)];
	const matches = [...people.values()].filter(p => nameKey(p.name).split(' ').at(-1) === last && nameKey(p.name)[0] === first?.[0]);
	return matches.length === 1 ? matches[0] : undefined;
}
const unmatchedFacilitators = [];
const cohorts = raw.cohorts.map(record => {
	const id = COHORT_IDS[record.id];
	const facilitatorIds = (record.fields.Facilitators ?? []).map(link => {
		const f = facilitators.get(link)?.fields ?? {};
		const found = byName.get(nameKey(f['Full name'])) ?? person(f.Email, f['Full name'], 'organizer') ?? sameSurname(f['Full name']);
		if (!found) { unmatchedFacilitators.push(`${id}: ${f['Full name']}`); return undefined; }
		if (RANK[found.role] < RANK.organizer) found.role = 'organizer';
		return found.id;
	}).filter(Boolean);
	return {
		id, ...startTime(record.fields['Meeting time'] ?? ''), room: rooms.get(record.id) ?? 'Room to be announced',
		track: id.startsWith('G') ? 'Graduate' : 'Undergraduate', facilitatorIds, capacity: CAPACITY
	};
}).sort((a, b) => a.id.localeCompare(b.id));

// Fellows: applications linked to a cohort.
const track = year => (/undergrad/i.test(year ?? '') ? 'Undergraduate' : 'Graduate');
const fellowByApplication = new Map();
for (const record of raw.applications) {
	const f = record.fields;
	const cohortId = COHORT_IDS[f.Cohort?.[0]];
	if (!cohortId) continue;
	const found = people.get(mail(f.Email)) ?? person(f.Email, f['Full name'], 'fellow');
	if (!found) continue;
	Object.assign(found, {
		cohortId, year: clean(f['Program/year']), course: clean(f['Major/field']).slice(0, 80),
		joined: found.joined || String(f['Created time'] ?? '').slice(0, 10)
	});
	fellowByApplication.set(record.id, found);
}
const fellows = [...fellowByApplication.values()];
const fellowByEmail = new Map(fellows.map(f => [f.email, f]));
for (const record of raw.applications) { // the address a fellow applied with, when it differs
	const found = fellowByApplication.get(record.id);
	if (found) fellowByEmail.set(mail(record.fields.Email), found);
}
const fellowByName = new Map(fellows.map(f => [nameKey(f.name), f]));
const fellowFor = (email, name) => fellowByEmail.get(mail(email)) ?? fellowByName.get(nameKey(name));

// --- Weekly forms, attendance, switches ---------------------------------------------

const weekOf = value => Number(String(Array.isArray(value) ? value[0] : value).match(/Week (\d+)/)?.[1]);
const latest = new Map(); // one form per fellow and week: the last one sent
let unmatchedForms = 0;
for (const record of raw.feedback) {
	const f = record.fields;
	const fellow = fellowFor(f['Fellow email'], f['Fellow name']);
	const week = weekOf(f.Week);
	if (!fellow || !week) { unmatchedForms += 1; continue; }
	const key = `${fellow.id}:${week}`;
	if (!latest.has(key) || String(f['Submitted at']) > String(latest.get(key).fields['Submitted at'])) latest.set(key, record);
}
const forms = [];
const register = [];
for (const [key, record] of latest) {
	const f = record.fields;
	const [personId, week] = [key.split(':')[0], Number(key.split(':')[1])];
	const fellow = fellows.find(p => p.id === personId);
	const attended = COHORT_IDS[f.Cohort?.[0]] ?? fellow.cohortId;
	const rating = value => Math.min(7, Math.max(1, Math.round(Number(value) || 1)));
	forms.push({
		id: record.id, personId, week, cohortId: attended, session: rating(f['Session enjoyment']),
		readings: rating(f.Readings), facilitation: rating(f['Discussion quality']),
		takeaway: '', improve: '', at: String(f['Submitted at'] ?? '').slice(0, 10)
	});
	register.push({ personId, week, status: attended === fellow.cohortId ? 'present' : 'makeup', by: 'weekly-form' });
}

const switches = [];
for (const record of raw.makeups) {
	const f = record.fields;
	const fellow = fellowFor(f['Fellow email'], f['Fellow name']);
	const [from, to] = [COHORT_IDS[f['Assigned cohort']?.[0]], COHORT_IDS[f['Requested cohort']?.[0]]];
	if (!fellow || !from || !to) continue;
	switches.push({
		id: record.id, personId: fellow.id, kind: 'makeup', week: weekOf(f['Week to make up']) || undefined, from, to,
		reason: 'Sent through the make-up form.', status: 'approved', at: String(f['Submitted at'] ?? '').slice(0, 10)
	});
}
for (const record of raw.applications) { // cohort changes an organizer reviewed
	const fellow = fellowByApplication.get(record.id);
	let history = [];
	try { history = JSON.parse(record.fields['Cohort allocation history'] ?? '[]'); } catch { /* unreadable history is skipped */ }
	for (const entry of fellow ? history : []) {
		const [from, to] = [COHORT_IDS[entry.from?.[0]], COHORT_IDS[entry.to?.[0]]];
		if (!from || !to || !/^(approved|declined)$/i.test(entry.decision ?? '')) continue;
		switches.push({
			id: entry.id, personId: fellow.id, kind: 'permanent', from, to, reason: 'Cohort change request.',
			status: entry.decision.toLowerCase(), reviewedBy: byName.get(nameKey(entry.reviewer))?.id, at: String(entry.at ?? '').slice(0, 10)
		});
	}
}
switches.sort((a, b) => b.at.localeCompare(a.at));

const applications = raw.applications.filter(record => clean(record.fields['Full name'])).map(record => {
	const f = record.fields;
	return {
		id: record.id, name: clean(f['Full name']), email: mail(f.Email), year: clean(f['Program/year']),
		course: clean(f['Major/field']).slice(0, 80), track: track(f['Program/year']),
		mlBackground: Number(f['ML/AI score (1–5)']) || 0, submittedAt: String(f['Created time'] ?? '').slice(0, 10),
		decision: DECISIONS.includes(f.Final) ? f.Final : undefined, cohortId: COHORT_IDS[f.Cohort?.[0]]
	};
});

// --- Forum and forecasts: the linkpost and its open questions, with no invented activity ---

const { seed } = await import('../src/lib/portal/seed.ts');
const example = seed();
// PORTAL_POST_AUTHOR: the address of the person the linkpost is credited to. Defaults to the first exec.
const poster = people.get(mail(process.env.PORTAL_POST_AUTHOR)) ?? [...people.values()].find(p => p.role === 'exec');
const posts = poster ? example.posts.map(post => ({ ...post, authorId: poster.id })) : [];
const questions = example.questions.filter(q => q.topic === 'AI' && q.outcome === undefined);

const list = [...people.values()].sort((a, b) => RANK[b.role] - RANK[a.role] || a.name.localeCompare(b.name));
writeFileSync('tmp/portal-data.json', JSON.stringify({
	people: list, events: [], rsvps: {}, checkins: {}, posts, annotations: [], comments: [], questions, forecasts: [],
	cohorts, applications, forms, register, switches, membership: [], jobs: [], rounds: [], meetings: []
}));

const count = role => list.filter(p => p.role === role).length;
console.log(`people ${list.length}: ${count('exec')} exec, ${count('organizer')} organizers, ${count('member')} members, ${count('fellow')} fellows`);
console.log(`exec: ${execs.join('; ')}`);
const outside = list.filter(p => !p.email.endsWith('@mit.edu'));
console.log(`with a cohort ${fellows.length}; no MIT address, so no MIT sign-in: ${outside.length} (${['exec', 'organizer', 'member', 'fellow'].map(role => `${outside.filter(p => p.role === role).length} ${role}`).join(', ')})`);
console.log(`cohorts ${cohorts.length}: ${cohorts.map(c => `${c.id} ${DAYS[c.day]} ${c.time} ${c.room} (${c.facilitatorIds.length} fac, ${fellows.filter(f => f.cohortId === c.id).length} fellows)`).join(' | ')}`);
if (unmatchedFacilitators.length) console.log(`facilitators left out (no address): ${unmatchedFacilitators.join('; ')}`);
console.log(`forms ${forms.length} (${unmatchedForms} of ${raw.feedback.length} rows matched no fellow), switches ${switches.length}, applications ${applications.length}`);
