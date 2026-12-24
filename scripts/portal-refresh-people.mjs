// Brings the portal's people up to date with the Ops Hub base in Airtable without touching
// anything else: adds members the portal does not have yet, marks members active or not,
// sets the date each was approved, and fills in earlier terms of involvement.
//
// Inputs, all exported to tmp/ (git-ignored, real names):
//   tmp/airtable-opshub.json        { people }: the People table
//   tmp/ops-memberships.json        the Memberships table: Status, Approved At
//   tmp/ops-program-history.json    the Program History table: one row per person, program and term
//   tmp/gt-people.json              optional: the MAIA People base's People table, for each person's class and major
//   tmp/gt-involvement.json         optional: the current rows of its History table that have a Role, as { person, role, term, program, cohort, sessions, weeks }
//
//   node --experimental-strip-types scripts/portal-refresh-people.mjs [--dry] [--history] [--alum] [--profile] [--past] [--approve id,id]
//
// What changes: new rows in people; `active`, `joined` on members; `history` on everyone
// matched; and who is an organizer, which follows the People table's Internal Role and
// nothing else (not Slack). This term's facilitators keep organizer access, since taking
// attendance needs it, and exec are left alone. Titles, cohorts, bios and every other
// table are untouched.
//
// Roles wait for David (src/lib/portal/roleSignOff.ts): who would be added, become or stop being an organizer, or be marked
// active, inactive or an alum is listed under "Waiting for David" and written only for the people named after --approve.
import { existsSync, readFileSync } from 'node:fs';
import postgres from 'postgres';
import { programOf } from '../src/lib/portal/roleRows.ts';
import { approvedIn } from '../src/lib/portal/roleSignOff.ts';

const url = process.env.PORTAL_DATABASE_URL ?? readFileSync('.env.local', 'utf8').match(/^PORTAL_DATABASE_URL=(.+)$/m)?.[1];
if (!url) throw new Error('Set PORTAL_DATABASE_URL.');
if (!/@(127\.0\.0\.1|localhost)[:/]/.test(url) && !process.argv.includes('--not-local')) throw new Error('That is not a local database. Pass --not-local to change it anyway.');
const dry = process.argv.includes('--dry');
// --history writes only people's history and leaves roles, dates and who is active alone.
const write = !dry && !process.argv.includes('--history') && !process.argv.includes('--alum') && !process.argv.includes('--profile') && !process.argv.includes('--past');
// --alum writes only who is an alum.
const alumOnly = !dry && process.argv.includes('--alum');
// --profile writes only class and major.
const profileOnly = !dry && process.argv.includes('--profile');
// --past writes only what the roles in MAIA People's History add: people from earlier terms and their history.
const pastOnly = !dry && process.argv.includes('--past');
const approved = approvedIn(process.argv);
const waiting = [];
/** Whether a change to someone's role may be made; one David hasn't signed off is listed instead. */
const signedOff = (person, change) => approved.has(person.id) || (waiting.push(`${person.name} (${person.id}): ${change}`), false);
const read = path => JSON.parse(readFileSync(path, 'utf8'));
// Being a member or organizing is not a program anyone took part in, though History names one for it.
const rolesOnFile = () => read('tmp/gt-involvement.json').map(row => ({ ...row, program: programOf(row.program) }));
const fields = rows => new Map(rows.map(row => [row.id, row.fields]));

const ops = fields(read('tmp/airtable-opshub.json').people);
const memberships = read('tmp/ops-memberships.json').map(row => row.fields);
const programs = read('tmp/ops-program-history.json').map(row => row.fields);
const { TERM } = await import('../src/lib/portal/model.ts');
const { studiesOf } = await import('../src/lib/portal/studies.ts');

const mail = value => String(value ?? '').trim().toLowerCase();
const nameKey = value => String(value ?? '').normalize('NFD').replace(/[^a-zA-Z ]/g, '').toLowerCase().trim();
const emailsOf = person => ['MIT Email', 'Default Email', 'Personal Email'].map(key => mail(person[key])).filter(Boolean);
const day = value => (/^\d{4}-\d{2}-\d{2}/.test(String(value ?? '')) ? String(value).slice(0, 10) : '');
const term = value => String(value ?? '').match(/\b(Spring|Summer|Fall) \d{4}\b/)?.[0] ?? '';

// What a Program History row says someone did, if it is evidence they took part.
const TOOK_PART = new Set(['Attended', 'Completed', 'Accepted / Enrolled', 'Rostered', 'Reported completion', 'Reported participation']);
const INTRO = { 'HAIST/MAIA Intro Fellowship': 'Intro fellowship', 'MAIA/AISST Intro Technical Fellowship': 'Intro technical fellowship', 'MAIA/AISST Intro Policy Fellowship': 'Intro policy fellowship' };
// The cohort a row names after the term: "Fall 2025 | Atticus" is "Atticus". Older bases wrote it as a linked record.
function cohortOf(row) {
	const label = String(row['Cohort / Term'] ?? '').split('|').slice(1).join('|').trim();
	const linked = [...label.matchAll(/\['([^']+)'\]/g)].map(match => match[1]);
	return (linked.length ? linked.join(', ') : label).replace(/^\((.*)\)$/, '$1').replace(/^#\d+ /, '').trim();
}
// How many sessions the source counted them at, where it says.
const COUNTED = [/(\d+) distinct recorded weeks/, /(\d+) explicit weekly checkboxes checked/, /(\d+) explicit [Pp]resent marks/, /attendance linked-record count: (\d+)/];
function sessionsOf(row) {
	const notes = String(row['Evidence Notes'] ?? '');
	const found = COUNTED.map(pattern => notes.match(pattern)?.[1]).find(Boolean);
	return found ? Number(found) : undefined;
}
// A fellow's line carries the cohort, how the source marked them and the sessions it counted.
const detail = row => {
	const status = row['Participation Status'];
	// The weeks the source lists them at: "4 distinct recorded weeks: [1, 2, 3, 7]".
	const listed = String(row['Evidence Notes'] ?? '').match(/weeks?[^\[\]]{0,60}: \[([\d, ]+)\]/)?.[1];
	const weeks = listed ? [...new Set(listed.split(',').map(Number).filter(Boolean))].sort((a, b) => a - b) : undefined;
	const extra = { cohort: cohortOf(row) || undefined, status: status === 'Completed' || status === 'Attended' ? status : undefined, sessions: sessionsOf(row) || undefined, weeks };
	return Object.fromEntries(Object.entries(extra).filter(([, value]) => value !== undefined));
};
function involvement(row) {
	const when = term(row['Cohort / Term']) || term(row['History Entry']);
	if (row.Program === 'AISF' && TOOK_PART.has(row['Participation Status']) && when) return { what: 'AISF fellow', when, ...detail(row) };
	// Organizing rows are AISF rosters (the cohort is named after whoever ran it), bar the odd self-report.
	if (row.Program === 'MAIA Organizing' && when) return /AISF/.test(row['History Entry']) ? { what: 'AISF facilitator', when, ...(cohortOf(row) ? { cohort: cohortOf(row) } : {}) } : { what: 'Organizer', when };
	if (INTRO[row.Program] && TOOK_PART.has(row['Participation Status']) && when) return { what: INTRO[row.Program], when, ...detail(row) };
	// A CV that says "Member, 2022–" is worth showing, marked as the person's own account.
	if (row.Program === 'Membership' && row['Participation Status'] !== 'Membership approved' && /^\d{4}/.test(String(row['Start as Reported'] ?? ''))) {
		return { what: 'Member, by their own account', when: String(row['Start as Reported']).slice(0, 4) };
	}
}
const pastOf = new Map();
for (const row of programs) {
	const item = involvement(row);
	if (!item || item.when === TERM.label) continue; // this term is shown from the live roster
	for (const id of row.Person ?? []) pastOf.set(id, [...(pastOf.get(id) ?? []), item]);
}
// Summer 2026 has no facilitator roster: its cohorts are named after whoever ran them (a first name and
// initial, then the time slot). A name that fits exactly one organizer or facilitator in the People table is credited with it.
const SHORT = { ellie: 'elliott' }; // the name a cohort was labelled with, where it is not the one on record
const runners = [...ops].filter(([, person]) => (person['Internal Role'] ?? []).length);
const unplaced = new Set();
for (const label of new Set(programs.filter(row => row.Program === 'AISF' && term(row['Cohort / Term']) === 'Summer 2026').map(cohortOf).filter(Boolean))) {
	const [who, slot] = label.split(' — ');
	const [first, initial = ''] = who.split(' ');
	const named = ([, person]) => {
		const [given, ...rest] = String(person['Full Name'] ?? '').trim().split(/\s+/);
		return nameKey(given) === (SHORT[nameKey(first)] ?? nameKey(first)) && nameKey(rest.at(-1) ?? '').startsWith(nameKey(initial));
	};
	// Someone who has since stepped back from organizing is looked for among everyone.
	const fits = runners.filter(named).length ? runners.filter(named) : [...ops].filter(named);
	if (fits.length !== 1 || !slot) { unplaced.add(who); continue; }
	pastOf.set(fits[0][0], [...(pastOf.get(fits[0][0]) ?? []), { what: 'AISF facilitator', when: 'Summer 2026', cohort: slot }]);
}
if (unplaced.size) console.log(`Summer 2026 cohorts with no single match in the People table: ${[...unplaced].join(', ')}.`);
const membershipOf = new Map(memberships.map(row => [row.Member?.[0], row]));
// Where the Ops Hub's Program History and MAIA People's roles disagree about a fellowship, MAIA People wins:
// the Ops Hub linked some people by name, and MAIA People is where those links are corrected. With both MAIA People
// exports present, a fellowship term is taken from the Ops Hub only if MAIA People has that person in a program then.
const TERM_CODE = { Spring: 'SP', Summer: 'SU', Fall: 'FA', Winter: 'IAP' };
const involved = new Map(); // address -> the terms MAIA People has them in a program
if (existsSync('tmp/gt-people.json') && existsSync('tmp/gt-involvement.json')) {
	const termsOf = Map.groupBy(rolesOnFile().filter(row => row.role === 'Fellow' || row.program), row => row.person);
	for (const { id, fields: person } of read('tmp/gt-people.json')) {
		const terms = new Set((termsOf.get(id) ?? []).map(row => row.term));
		for (const address of [...emailsOf(person), ...String(person['Other Emails'] ?? '').split(/[\s,;]+/).map(mail), person.Kerberos ? `${mail(person.Kerberos)}@mit.edu` : ''].filter(Boolean)) involved.set(address, new Set([...(involved.get(address) ?? []), ...terms]));
	}
}
const heldByMaiaPeople = (emails, item) => {
	const [, season, year] = String(item.when).match(/^(Spring|Summer|Fall|Winter) 20(\d\d)$/) ?? [];
	if (!involved.size || !season || !/fellow/i.test(item.what)) return true;
	return emails.some(address => involved.get(address)?.has(TERM_CODE[season] + year));
};

// Every address MAIA People has for one person, so someone the Ops Hub knows by one address and the portal by
// another is still found as the same person. A row merged into another is left out: the survivor holds its addresses.
const gtPeople = existsSync('tmp/gt-people.json') ? read('tmp/gt-people.json').filter(({ fields: person }) => !person['Merged Into']?.length) : [];
const addressesOf = person => [...emailsOf(person), ...String(person['Other Emails'] ?? '').split(/[\s,;]+/).map(mail), person.Kerberos ? `${mail(person.Kerberos)}@mit.edu` : ''].filter(Boolean);
const sameAs = new Map();
for (const { fields: person } of gtPeople) {
	const all = addressesOf(person);
	for (const address of all) sameAs.set(address, all);
}
const expand = emails => [...new Set(emails.flatMap(address => [address, ...(sameAs.get(address) ?? [])]))];

// Whoever MAIA People marks Removed or Banned is never added to the portal, by any address it has for them.
const OUT = ['Removed', 'Banned'];
const keptOut = new Set(!existsSync('tmp/gt-people.json') ? [] : read('tmp/gt-people.json').filter(({ fields: person }) => OUT.includes(person.Standing))
	.flatMap(({ fields: person }) => [...emailsOf(person), ...String(person['Other Emails'] ?? '').split(/[\s,;]+/).map(mail), person.Kerberos ? `${mail(person.Kerberos)}@mit.edu` : ''].filter(Boolean)));

const sql = postgres(url, { onnotice: () => {} });
await sql.begin(async tx => {
	const people = await tx`select id, name, email, role, joined, history, active, alum, year, "gradYear", course, titles from portal.people`;
	const facilitators = new Set((await tx`select unnest("facilitatorIds") as id from portal.cohorts`).map(row => row.id));
	const stillOrganizers = new Set();
	const changed = [];
	const byEmail = new Map(people.filter(p => p.email).map(p => [mail(p.email), p]));
	const ids = new Set(people.map(p => p.id));
	const tally = { added: 0, active: 0, inactive: 0, dated: 0, history: 0, alum: 0, profile: 0, past: 0, pastHistory: 0 };
	const noEmail = [];

	for (const [recordId, person] of ops) {
		const membership = membershipOf.get(recordId);
		const emails = emailsOf(person);
		// By address only: two people can share a name. Any address MAIA People has for them counts.
		let found = expand(emails).map(address => byEmail.get(address)).find(Boolean);
		// The date they were approved: the Memberships record, else the welcome email noted in their history.
		const approved = day(membership?.['Approved At']) || day(membership?.['Acceptance Email Sent At'])
			|| String(person['Membership History'] ?? '').match(/accepted by (\d{4}-\d{2}-\d{2})/)?.[1] || day(person['Member Since']?.[0]) || '';

		const organizer = [person['Internal Role'] ?? []].flat().some(role => role === 'Organizer' || role === 'Exec');
		if (!found && emails.some(address => keptOut.has(address))) continue;
		if (!found && (membership || organizer)) {
			const email = emails[0] ?? '';
			// The portal knows people by their email address; a member with none on file is listed and left out.
			if (!email) {
				noEmail.push(String(person['Full Name'] ?? '').trim());
				continue;
			}
			let id = email.split('@')[0].replace(/[^a-z0-9._-]/g, '');
			while (ids.has(id)) id += '2';
			ids.add(id);
			found = {
				id, name: String(person['Full Name'] ?? '').trim(), email, role: organizer ? 'organizer' : 'member', joined: approved, history: null, active: null, fresh: true,
				...studiesOf(person), course: String(person['Field of Study'] ?? '')
			};
			if (!found.name) continue;
			if (!signedOff(found, `add as ${found.role}`)) continue;
			if (write) await tx`insert into portal.people (id, name, email, role, year, "gradYear", course, joined) values (${found.id}, ${found.name}, ${found.email}, ${found.role}, ${found.year}, ${found.gradYear}, ${found.course}, ${found.joined})`;
			tally.added += 1;
		}
		if (!found) continue;
		if (organizer) {
			stillOrganizers.add(found.id);
			if ((found.role === 'member' || found.role === 'fellow') && signedOff(found, `${found.role} to organizer`)) {
				changed.push(`${found.name} is now an organizer`);
				found.role = 'organizer';
				if (write) await tx`update portal.people set role = 'organizer' where id = ${found.id}`;
			}
		}

		// Active or not applies to members; organizers, exec and this term's fellows are active by being on the roster.
		if (membership && found.role === 'member') {
			const active = membership.Status === 'Active';
			tally[active ? 'active' : 'inactive'] += 1;
			if ((found.active !== false) !== active && signedOff(found, active ? 'mark active' : 'mark inactive') && write) await tx`update portal.people set active = ${active ? null : false} where id = ${found.id}`;
			const since = approved;
			if (since && since !== found.joined) {
				tally.dated += 1;
				if (write) await tx`update portal.people set joined = ${since} where id = ${found.id}`;
			}
		}
		// An alum is whoever the People table calls one, by type or by MIT affiliation.
		if (found.role === 'member' && !found.fresh) {
			const alum = person.Type === 'Alum' || person['MIT Affiliation'] === 'Alum';
			if (alum) tally.alum += 1;
			if (!!found.alum !== alum && signedOff(found, alum ? 'mark as an alum' : 'no longer an alum') && (write || alumOnly)) await tx`update portal.people set alum = ${alum ? true : null} where id = ${found.id}`;
		}

		// What the Ops Hub says replaces an older line for the same thing and term; several cohorts in a term are several lines.
		const fresh = [];
		for (const item of (pastOf.get(recordId) ?? []).filter(item => heldByMaiaPeople(emails, item))) {
			const same = fresh.findIndex(old => old.what === item.what && old.when === item.when && (old.what !== 'AISF facilitator' || old.cohort === item.cohort));
			if (same < 0) fresh.push(item);
			else if ((item.sessions ?? 0) > (fresh[same].sessions ?? 0) || (item.status === 'Completed' && fresh[same].status !== 'Completed')) fresh[same] = item;
		}
		const history = [...(found.history ?? []).filter(old => !fresh.some(item => item.what === old.what && item.when === old.when)), ...fresh];
		if (JSON.stringify(history) !== JSON.stringify(found.history ?? [])) {
			tally.history += 1;
			if (!dry && !alumOnly && !profileOnly && !pastOnly) await tx`update portal.people set history = ${tx.json(history)} where id = ${found.id}`;
			if (!pastOnly) found.history = history;
		}
	}
	// Class and major follow the MAIA People table wherever it has them; a blank there changes nothing.
	if (existsSync('tmp/gt-people.json')) {
		for (const { fields: person } of read('tmp/gt-people.json')) {
			const found = emailsOf(person).map(address => byEmail.get(address)).find(Boolean);
			if (!found) continue;
			const said = studiesOf(person);
			const year = said.year || found.year || '';
			const gradYear = said.year ? said.gradYear : found.gradYear ?? null;
			const course = String(person['Field of Study'] ?? '').trim() || found.course || '';
			if (year === (found.year ?? '') && gradYear === (found.gradYear ?? null) && course === (found.course ?? '')) continue;
			tally.profile += 1;
			if (write || profileOnly) await tx`update portal.people set year = ${year}, "gradYear" = ${gradYear}, course = ${course} where id = ${found.id}`;
		}
	}
	// Everyone the MAIA People base has in a program in an earlier term is in the portal. Someone the portal does not
	// have is added as an inactive fellow, or an inactive member where the base has them as a member, organizer or exec.
	// Their terms become history, beside what the Ops Hub gave; an alum there is an alum here.
	if (existsSync('tmp/gt-people.json') && existsSync('tmp/gt-involvement.json')) {
		const SEASONS = { FA: 'Fall', SP: 'Spring', SU: 'Summer', IAP: 'Winter' };
		const WHAT = { AISF: 'AISF fellow', 'Intro Fellowship (with AIST)': 'Intro fellowship', Hermes: 'Hermes fellow' };
		const line = row => {
			const weeks = String(row.weeks ?? '').split(',').map(Number).filter(Boolean);
			const what = row.role === 'Fellow' ? WHAT[row.program] ?? (row.program || 'Fellow') : row.program === 'AISF' ? 'AISF facilitator' : row.role;
			return { what, when: `${SEASONS[row.term.slice(0, -2)]} 20${row.term.slice(-2)}`, ...(row.cohort ? { cohort: row.cohort } : {}), ...(row.sessions ? { sessions: row.sessions } : {}), ...(weeks.length ? { weeks } : {}) };
		};
		const rowsOf = Map.groupBy(rolesOnFile(), row => row.person);
		const noAddress = [];
		for (const { id: recordId, fields: person } of read('tmp/gt-people.json')) {
			const rows = rowsOf.get(recordId) ?? [];
			// Being a member is the role itself, so only programs and organizing are written as history.
			const past = rows.filter(row => row.role !== 'Member').map(line).filter(item => item.when !== TERM.label);
			if (!rows.some(row => line(row).when !== TERM.label) || OUT.includes(person.Standing) || person['Merged Into']?.length) continue;
			const emails = addressesOf(person);
			let found = emails.map(address => byEmail.get(address)).find(Boolean);
			const alum = person.Standing === 'Alum';
			if (!found) {
				const name = String(person['Full Name'] ?? '').trim();
				if (!emails[0] || !name) { if (name) noAddress.push(name); continue; }
				let id = emails[0].split('@')[0].replace(/[^a-z0-9._-]/g, '');
				while (ids.has(id)) id += '2';
				ids.add(id);
				found = {
					id, name, email: emails[0], role: rows.some(row => row.role !== 'Fellow') ? 'member' : 'fellow', history: [], fresh: true,
					...studiesOf(person), course: String(person['Field of Study'] ?? '')
				};
				if (!signedOff(found, `add as a past ${found.role}`)) continue;
				byEmail.set(found.email, found);
				tally.past += 1;
				if (write || pastOnly) await tx`insert into portal.people (id, name, email, role, year, "gradYear", course, joined, active, alum) values (${found.id}, ${found.name}, ${found.email}, ${found.role}, ${found.year}, ${found.gradYear}, ${found.course}, '', false, ${alum ? true : null})`;
			} else if (alum && !found.alum && signedOff(found, 'mark as an alum') && (write || pastOnly)) await tx`update portal.people set alum = true where id = ${found.id}`;
			const history = [...(found.history ?? [])];
			for (const item of past) {
				const same = history.findIndex(old => old.when === item.when && (old.what === item.what || (/^Intro .*fellowship$/.test(old.what) && item.what === 'Intro fellowship')));
				if (same < 0) history.push(item);
				else {
					// What the portal already says is kept, except which sessions they came to: MAIA People holds that.
					const { weeks, sessions = weeks?.length } = item;
					history[same] = { ...item, ...history[same], ...(weeks ? { weeks, sessions } : {}) };
				}
			}
			if (JSON.stringify(history) === JSON.stringify(found.history ?? [])) continue;
			if (!found.fresh) tally.pastHistory += 1;
			found.history = history;
			if (write || pastOnly) await tx`update portal.people set history = ${tx.json(history)} where id = ${found.id}`;
		}
		if (noAddress.length) console.log(`In MAIA People with no email address, left out: ${noAddress.join(', ')}.`);
	}
	// An organizer the People table no longer lists goes back to member, unless they facilitate this term
	// or hold the Operations title, which is given by hand to someone the base does not list as an organizer.
	for (const p of people) {
		if (p.role !== 'organizer' || stillOrganizers.has(p.id) || facilitators.has(p.id) || p.titles?.includes('Operations')) continue;
		if (!signedOff(p, 'organizer to member')) continue;
		changed.push(`${p.name} is no longer an organizer`);
		if (write) await tx`update portal.people set role = 'member', titles = null, card = null where id = ${p.id}`;
	}
	if (changed.length) console.log(changed.join('\n'));
	if (waiting.length) console.log(`Waiting for David, not written: ${waiting.length}\n  ${[...new Set(waiting)].join('\n  ')}`);
	console.log(`${dry ? 'Would change' : 'Changed'}: ${tally.added} members added, ${tally.active} active and ${tally.inactive} inactive members marked, ${tally.dated} approval dates set, ${tally.alum} alums, ${tally.history} people with more history, ${tally.profile} with a new class or major, ${tally.past} people from earlier terms added and ${tally.pastHistory} given more history from the MAIA People base.`);
	if (noEmail.length) console.log(`Left out, no email address on file: ${noEmail.join(', ')}.`);
});
await sql.end();
