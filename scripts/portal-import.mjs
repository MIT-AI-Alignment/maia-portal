// Builds the portal's data for a term from MAIA's own records and writes it to
// tmp/portal-data.json, ready for scripts/portal-load.mjs. Nothing here is
// committed: both inputs and the output hold real names and live under tmp/.
//
//   node --experimental-strip-types scripts/portal-import.mjs
//
// Inputs (all read-only):
//   tmp/airtable-raw.json   records of the term's AISF Airtable base, by table
//   tmp/slack-rosters.json  { members, membersGeneral }: [{ name, email }], used only as an address book for facilitators' emails
//   tmp/titles.json         optional: { title: [names] }, e.g. who directs AISF
//   tmp/photos.json         optional: { email: path }, from scripts/portal-photos.mjs
//   tmp/airtable-member-apps.json  optional: records of the Member Applications table
//   tmp/mit-emails.json     optional: [{ name, mitEmail }] looked up in the MIT directory
//   tmp/airtable-spring26.json, tmp/airtable-2023-attendance.json, tmp/airtable-opshub.json  optional: earlier fellowships, for people's history
//   tmp/members.json        optional: the Members table in Airtable, as
//                           [{ name, email, alternates, organizer, card, year, course, joined }]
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
//   projects      the four MAIA already runs, with their leads; logbooks start empty
// Events, one-on-ones, comments and forecasts start empty.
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
// One entry per person, however many addresses lead to them.
const everyone = () => [...new Set(people.values())];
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

// Slack first: its addresses are the MIT ones. Members come from the Members table in
// Airtable (tmp/members.json); the Slack member channels include partner groups and alumni.
let members = [];
try { members = read('tmp/members.json'); } catch { /* no member export yet: nobody is imported as a plain member */ }
for (const m of members) {
	const found = person(m.email, m.name, m.organizer ? 'organizer' : 'member', { year: m.year, course: m.course, joined: m.joined });
	if (!found) continue;
	if (m.card) found.hasCard = true;
	for (const other of m.alternates ?? []) if (!people.has(mail(other))) people.set(mail(other), found); // same person, other address
}
// Organizers are whoever the Ops Hub's People table marks as one ("Internal Role"), never
// who happens to be in a Slack channel.
try {
	for (const { fields: f } of read('tmp/airtable-opshub.json').people) {
		const roles = [f['Internal Role'] ?? []].flat();
		const email = f['MIT Email'] ?? f['Default Email'] ?? f['Personal Email'];
		if (email && (roles.includes('Organizer') || roles.includes('Exec'))) person(email, f['Full Name'], 'organizer');
	}
} catch { /* no export of the Ops Hub: organizers come from the Members table alone */ }

// Exec comes from the site's public profiles, matched to a roster entry by name.
const profiles = readFileSync('src/lib/people.ts', 'utf8').replace(/^\s*\/\/.*$/gm, '').split(/\n\t'[a-z0-9-]+': \{/).slice(1);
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
	const same = p => nameKey(p.name).split(' ').at(-1) === last && nameKey(p.name)[0] === first?.[0];
	const matches = everyone().filter(same);
	if (matches.length === 1) return matches[0];
	// Otherwise the Slack member channels, used only as an address book.
	const listed = [...(slack.members ?? []), ...(slack.membersGeneral ?? [])].filter(m => same(m) && mail(m.email).endsWith('@mit.edu'));
	return new Set(listed.map(m => mail(m.email))).size === 1 ? person(listed[0].email, name, 'organizer') : undefined;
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
// People type their name and address by hand on the weekly form, so a fellow is found by,
// in order: the address, the full name, the part of the address before the @ (someone who
// applied with one address and writes another), a shorter form of their name (a middle and last name
// for someone who has three), a first name on its own when only one fellow in that cohort
// (or, failing that, in the whole fellowship) has it. Each must point at exactly one fellow.
const only = list => (list.length === 1 ? list[0] : undefined);
const local = value => mail(value).split('@')[0];
const nickname = words => {
	const same = words.length > 1 ? only(fellows.filter(f => nameKey(f.name).split(' ').at(-1) === words.at(-1))) : undefined;
	return same && nameKey(same.name)[0] === words[0][0] ? same : undefined;
};
const fellowFor = (email, name, cohortId) => {
	const exact = fellowByEmail.get(mail(email)) ?? fellowByName.get(nameKey(name));
	if (exact) return exact;
	const words = nameKey(name).split(' ').filter(Boolean);
	const has = fellow => { const own = nameKey(fellow.name).split(' '); return words.length > 0 && words.every(word => own.includes(word)); };
	return (local(email).length > 2 ? only(fellows.filter(f => local(f.email) === local(email))) : undefined)
		?? (words.length > 1 ? only(fellows.filter(has)) : undefined)
		?? (cohortId ? only(fellows.filter(f => f.cohortId === cohortId && has(f))) : undefined)
		?? only(fellows.filter(has))
		// A nickname with the same surname and first letter ("Valia" for Vasiliki), when no other fellow has that surname.
		?? nickname(words)
};

// --- Weekly forms, attendance, switches ---------------------------------------------

const weekOf = value => Number(String(Array.isArray(value) ? value[0] : value).match(/Week (\d+)/)?.[1]);
const latest = new Map(); // one form per fellow and week: the last one sent
let unmatchedForms = 0;
for (const record of raw.feedback) {
	const f = record.fields;
	const fellow = fellowFor(f['Fellow email'], f['Fellow name'], COHORT_IDS[f.Cohort?.[0]]);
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
		// What the fellow wrote: their biggest update from the week, and anything in the open box.
		takeaway: String(f['Biggest update'] ?? '').trim(), improve: String(f['Curriculum or facilitator feedback'] ?? '').trim(), vibes: String(f['Vibes box'] ?? '').trim() || undefined, at: String(f['Submitted at'] ?? '').slice(0, 10)
	});
	register.push({ personId, week, status: attended === fellow.cohortId ? 'present' : 'makeup', by: 'weekly-form' });
}

// Attendance a facilitator or organizer recorded in Airtable's attendance table is the
// source of truth: it replaces whatever the weekly form implied for that fellow and week.
const application = new Map(raw.applications.map(record => [record.id, record.fields]));
for (const record of raw.attendance ?? []) {
	const f = record.fields;
	const who = application.get(f.Fellow?.[0]);
	const fellow = who && fellowFor(who.Email, who['Full name']);
	const week = Number(f.Week);
	if (!fellow || !week) continue;
	const said = String(f['Attendance status'] ?? '');
	if (!said || /not recorded/i.test(said)) continue;
	const status = /excus/i.test(said) ? 'excused' : /absent/i.test(said) ? 'absent' : COHORT_IDS[f['Attended cohort']?.[0]] === fellow.cohortId ? 'present' : 'makeup';
	const at = register.findIndex(row => row.personId === fellow.id && row.week === week);
	if (at >= 0) register.splice(at, 1);
	// When they were checked in at the session, written back by the portal (for timeliness).
	const checkedIn = f['Checked in at'] ? new Date(f['Checked in at']).toISOString() : undefined;
	register.push({ personId: fellow.id, week, status, by: 'airtable', ...(checkedIn ? { at: checkedIn } : {}) });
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
const poster = people.get(mail(process.env.PORTAL_POST_AUTHOR)) ?? everyone().find(p => p.role === 'exec');
// The linkpost is credited to its source, not to whoever loaded it.
const posts = poster ? example.posts.map(post => ({ ...post, authorId: poster.id, byline: 'OpenAI' })) : [];
// Events found by hand (tmp/events.json, PortalEvent[]); the public calendar supplies the rest.
let events = [];
try { events = read('tmp/events.json'); } catch { /* none */ }
const questions = example.questions.filter(q => q.topic === 'AI' && q.outcome === undefined);

// MIT addresses confirmed by hand (tmp/mit-emails.json: [{ name, mitEmail }]) replace personal ones.
try {
	for (const entry of read('tmp/mit-emails.json')) {
		const found = byName.get(nameKey(entry.name));
		if (found && mail(entry.mitEmail).endsWith('@mit.edu') && !people.has(mail(entry.mitEmail))) found.email = mail(entry.mitEmail);
	}
} catch { /* none looked up */ }

// Named responsibilities (tmp/titles.json: { "Director of AISF": [names], … }). Anyone holding one is at least an organizer.
try {
	for (const [title, names] of Object.entries(read('tmp/titles.json'))) {
		for (const name of names) {
			const found = byName.get(nameKey(name));
			if (!found) { console.log(`title "${title}": nobody called ${name}`); continue; }
			found.titles = [...(found.titles ?? []), title];
			if (RANK[found.role] < RANK.organizer) found.role = 'organizer';
		}
	}
} catch { /* no titles */ }

// Profile photos fetched by scripts/portal-photos.mjs (tmp/photos.json: { email: path }).
try {
	for (const [email, path] of Object.entries(read('tmp/photos.json'))) if (people.has(email)) people.get(email).photo = path;
} catch { /* no photos */ }
try { // the site's public organizer photos fill the gaps
	for (const [name, path] of Object.entries(read('tmp/photos-by-name.json'))) {
		const found = byName.get(nameKey(name));
		if (found && !found.photo) found.photo = path;
	}
} catch { /* none */ }

// Past involvement the roster cannot show, from the Members table's tags.
try {
	const TAGS = { ARENA: 'ARENA participant', 'Research Lead': 'Research lead', Alum: 'Alum' };
	for (const record of read('tmp/airtable-members.json')) {
		const found = people.get(String(record.fields.Email ?? '').trim().toLowerCase());
		const history = (record.fields.TAGS ?? []).filter(tag => TAGS[tag]).map(tag => ({ what: TAGS[tag] }));
		if (found && history.length) found.history = history;
	}
} catch { /* no member records */ }

// Earlier fellowships, from the bases of those terms when their exports are present:
//   tmp/airtable-spring26.json          { aisf: [...] }, the AISF table (Name, Email, Role, Cohort)
//   tmp/airtable-2023-attendance.json   the Fall 2023 Attendance table (Name only)
// Spring 2026 is matched by email, then by name; Fall 2023 by a name only one person has.
const past = (found, what, when) => {
	if (found && !(found.history ?? []).some(item => item.what === what && item.when === when)) found.history = [{ what, when }, ...(found.history ?? [])];
};
const onlyByName = name => {
	const same = everyone().filter(p => nameKey(p.name) === nameKey(name));
	return same.length === 1 ? same[0] : undefined;
};
try {
	for (const record of read('tmp/airtable-2023-attendance.json')) past(onlyByName(record.fields.Name), 'AISF fellow', 'Fall 2023');
} catch { /* no 2023 export */ }
try {
	for (const { fields: f } of read('tmp/airtable-spring26.json').aisf) {
		past(people.get(mail(f.Email)) ?? onlyByName(f.Name), f.Role === 'Facilitator' ? 'AISF facilitator' : 'AISF fellow', 'Spring 2026');
	}
} catch { /* no Spring 2026 export */ }

// The newer base's People table keeps an "AISF History" line per term, e.g.
// "Fall 2024: attended; completion not established." (tmp/airtable-opshub.json, { people }).
// A term counts when the person was enrolled, on the roster, attended or completed;
// an application, an offer or a rejection alone does not. This term is shown live.
const thisTerm = (await import('../src/lib/portal/model.ts')).TERM.label;
try {
	for (const { fields: f } of read('tmp/airtable-opshub.json').people) {
		const found = [f['MIT Email'], f['Default Email'], f['Personal Email']].map(address => people.get(mail(address))).find(Boolean);
		for (const [, term, said] of String(f['AISF History'] ?? '').matchAll(/((?:Spring|Summer|Fall) \d{4})\s*:\s*([^\n]*)/g)) {
			if (term !== thisTerm && /\b(enrolled|attended|completed|on roster)\b/.test(said) && !/rejection|withdrawn/.test(said)) past(found, 'AISF fellow', term);
		}
	}
} catch { /* no export of the newer base */ }

// Standouts: facilitators name them in their weekly reflection. A fellow counts when
// their full name, or a first name only they have in that session, appears in it.
const standouts = [];
for (const record of raw.reflections ?? []) {
	const f = record.fields;
	const said = ` ${nameKey(f['Fellows who stood out'])} `;
	const [cohortId, week] = [COHORT_IDS[f.Cohort?.[0]], weekOf(f.Week)];
	if (!cohortId || !week || said.trim().length < 2) continue;
	const present = fellows.filter(p => p.cohortId === cohortId || forms.some(form => form.personId === p.id && form.week === week && form.cohortId === cohortId));
	const first = p => nameKey(p.name).split(' ')[0];
	for (const p of present) {
		const alone = present.filter(other => first(other) === first(p)).length === 1;
		if ((said.includes(` ${nameKey(p.name)} `) || (alone && said.includes(` ${first(p)} `))) && !standouts.some(s => s.personId === p.id && s.week === week)) {
			// Most reflections give each fellow a line, "Name - what they did"; the rest of that line is the comment.
			const line = String(f['Fellows who stood out']).split('\n').find(row => ` ${nameKey(row)} `.includes(` ${first(p)} `)) ?? '';
			const lead = line.match(/^(.{0,40}?)\s*(--|[-–—:])\s*/);
			const note = line.trim().split(/\s+/).length <= 3 ? '' : (lead && ` ${nameKey(lead[1])} `.includes(` ${first(p)} `) ? line.slice(lead[0].length) : line).trim();
			standouts.push({ personId: p.id, week, by: byName.get(nameKey(f['Facilitator name']))?.id ?? 'reflection', ...(note ? { note } : {}) });
		}
	}
}

// Facilitators' reflections on their sessions: the three 1–7 ratings and what they wrote.
const reflections = (raw.reflections ?? []).flatMap(record => {
	const f = record.fields;
	const [cohortId, week] = [COHORT_IDS[f.Cohort?.[0]], weekOf(f.Week)];
	if (!cohortId || !week) return [];
	const text = value => String(value ?? '').trim() || undefined;
	const rating = value => Math.min(7, Math.max(1, Math.round(Number(value) || 4)));
	return [{
		// The full name, or else one of that cohort's facilitators who shares a first or last name ("Ionel", "Daniel W").
		id: record.id, by: byName.get(nameKey(f['Facilitator name']))?.id
			?? cohorts.find(c => c.id === cohortId)?.facilitatorIds.find(id => {
				const words = nameKey(f['Facilitator name']).split(' ').filter(w => w.length > 1);
				return nameKey(everyone().find(p => p.id === id)?.name).split(' ').some(w => words.includes(w));
			}) ?? 'reflection', cohortId, week,
		discussion: rating(f['Discussion quality']), pacing: rating(f['Timing and pacing']), engagement: rating(f['Overall engagement']),
		notes: text(f['Facilitator reflection notes']), curriculum: text(f['Curriculum comments']), logistics: text(f['In-person logistics feedback']),
		vibes: text(f['Vibes box']), at: String(f['Submitted at'] ?? '').slice(0, 10)
	}];
});

// Membership applications (tmp/airtable-member-apps.json), with each reviewer's recorded stance.
let membership = [];
try {
	const { memberApplication } = await import('../src/lib/portal/memberApps.ts');
	membership = read('tmp/airtable-member-apps.json').flatMap(record => memberApplication(record, everyone()) ?? []).sort((a, b) => b.at.localeCompare(a.at));
} catch { /* no export */ }

// Card access is recorded on the Members table and only applies to organizers and exec.
for (const p of everyone()) {
	if (p.hasCard && RANK[p.role] >= RANK.organizer) p.card = 'active';
	delete p.hasCard;
}

// Projects MAIA already runs. Leads come from the named responsibilities; AISF facilitation
// takes every facilitator as a contributor. Everything else about them is edited in the portal.
const titled = title => everyone().filter(p => p.titles?.includes(title)).map(p => p.id);
const facilitatorIds = [...new Set(cohorts.flatMap(c => c.facilitatorIds))];
const execIds = everyone().filter(p => p.role === 'exec').map(p => p.id);
const { iconFor } = await import('../src/lib/portal/projects.ts');
const project = (id, name, summary, extra) => ({
	id, name, summary, icon: iconFor(name, summary), status: 'active', visibility: 'organizers', open: true,
	leadIds: [], contributorIds: [], requestIds: [], inactiveIds: [], links: [],
	// Every project opens with a blank-page Overview, started off with its description.
	pages: [{ id: `${id}-overview`, title: 'Overview', kind: 'notes', columns: [], rows: [], body: summary }],
	// Reminder clocks start from the import, not from when the work really began.
	proposedBy: execIds[0] ?? '', createdAt: new Date().toISOString(), log: [], ...extra
});
const directors = titled('Director of AISF');
const projects = [
	project('aisf-curriculum', 'AISF curriculum', 'Choosing and editing the weekly readings, and writing the facilitator guide for each session.',
		{ leadIds: directors, pages: [{ id: 'aisf-curriculum-overview', title: 'Overview', kind: 'notes', columns: [], rows: [], body: `Choosing and editing the weekly readings, and writing the facilitator guide for each session.\n\n[Public curriculum](https://mitaialignment.org/aisf/)` }] }),
	project('aisf-facilitation', 'AISF facilitation', 'Running the weekly cohort sessions: attendance, make-ups, and keeping fellows engaged.',
		{ leadIds: directors, contributorIds: facilitatorIds.filter(id => !directors.includes(id)), tool: 'aisf' }),
	project('member-applications', 'Member apps', 'Reading applications to become a MAIA member and deciding on them.',
		{ leadIds: execIds, visibility: 'exec', open: false, tool: 'membership' }),
	project('speaker-events', 'Speaker events', 'Guest talks: inviting speakers, booking rooms and getting people in the door.',
		{ leadIds: titled('Speaker events lead'), visibility: 'members' }),
	// More projects found by hand (tmp/projects.json: [{ id, name, summary, leads: [names], contributors: [names], visibility, tool }]).
	...(() => { try { return read('tmp/projects.json'); } catch { return []; } })().map(found => project(found.id, found.name, found.summary, {
		leadIds: (found.leads ?? []).map(name => byName.get(nameKey(name))?.id).filter(Boolean),
		contributorIds: (found.contributors ?? []).map(name => byName.get(nameKey(name))?.id).filter(Boolean),
		visibility: found.visibility ?? 'members', ...(found.tool ? { tool: found.tool } : {})
	}))
].filter(p => p.leadIds.length);

const list = everyone().sort((a, b) => RANK[b.role] - RANK[a.role] || a.name.localeCompare(b.name));
writeFileSync('tmp/portal-data.json', JSON.stringify({
	people: list, events, rsvps: {}, checkins: {}, posts, annotations: [], comments: [], questions, forecasts: [],
	cohorts, applications, forms, register, standouts, reflections, switches, membership, projects, rounds: [], meetings: []
}));

const count = role => list.filter(p => p.role === role).length;
console.log(`people ${list.length}: ${count('exec')} exec, ${count('organizer')} organizers, ${count('member')} members, ${count('fellow')} fellows`);
console.log(`exec: ${execs.join('; ')}`);
const outside = list.filter(p => !p.email.endsWith('@mit.edu'));
console.log(`with a cohort ${fellows.length}; no MIT address, so no MIT sign-in: ${outside.length} (${['exec', 'organizer', 'member', 'fellow'].map(role => `${outside.filter(p => p.role === role).length} ${role}`).join(', ')})`);
console.log(`cohorts ${cohorts.length}: ${cohorts.map(c => `${c.id} ${DAYS[c.day]} ${c.time} ${c.room} (${c.facilitatorIds.length} fac, ${fellows.filter(f => f.cohortId === c.id).length} fellows)`).join(' | ')}`);
if (unmatchedFacilitators.length) console.log(`facilitators left out (no address): ${unmatchedFacilitators.join('; ')}`);
console.log(`standouts ${standouts.length}, membership applications ${membership.length} (${membership.filter(m => m.status === 'pending').length} pending), photos ${list.filter(p => p.photo).length}, titles ${list.filter(p => p.titles).map(p => p.titles.join('+')).join(', ')}`);
console.log(`forms ${forms.length} (${unmatchedForms} of ${raw.feedback.length} rows matched no fellow), switches ${switches.length}, applications ${applications.length}`);
