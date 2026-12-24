// Brings the portal's people and roles into line with MAIA People (Airtable), the ground truth
// for who someone is and what role they hold. Reads the base directly; nothing is written to it.
//
// What MAIA People decides, for each portal person matched to a People record (by Kerberos, then email):
//   role       exec or organizer from a History row with that Role this term or a later one; otherwise member if any row ever
//              says Member, Organizer or Exec; otherwise fellow. Someone with no such row keeps
//              the portal's role, and is listed. A change made on the portal's Community page since those rows
//              were added (a History row) settles it instead, so a step down holds (src/lib/portal/roleSync.ts).
//   roleSince  the Started date of that Exec or Organizer row (its Term Start when undated)
//   since      when they first became a member, an organizer and exec: the earliest Started (or Term Start)
//              of any row at that role or higher
//   terms      the terms of their Member, Organizer and Exec rows ("Fall 2026"), newest first, listed on their profile.
//              A term counts once, for the highest role held in it.
//   active     whether they have any row with a Role this term or a later one
//   alum       People's Standing is Alum
//   dietary    People's Dietary Restrictions and Other Dietary Restrictions, where filled
//   year       degree and class year, and gradYear and gradTerm, when an undergraduate finishes (a year, and December or May;
//              src/lib/portal/studies.ts), where filled
//   history    a fellowship in an earlier term stays only if a row with a Role has this person in a program that
//              term. The Ops Hub's Program History, where these lines first came from, linked some people by name;
//              where the two disagree MAIA People wins.
// Left to the portal: titles (Operations and the like), and anyone holding the Operations
// title keeps their role. Nobody is removed from the portal; people missing from either side are listed.
//
//   PORTAL_PEOPLE_TOKEN=… node --experimental-strip-types scripts/portal-sync-people.mjs [--write] [--add] [--not-local]
//     [--approve id,id]
// Without --write it only prints what would change. --add also puts this term's people the portal lacks into it.
// --terms looks only at `terms` and leaves everything else as it is.
// Roles wait for David (src/lib/portal/roleSignOff.ts): a change to someone's role, their terms, or whether they are active or
// an alum is listed under "Waiting for David" and never written by --write alone. Show David the list, then name the
// people they said yes to after --approve. The same goes for whoever --add would put in.
import { readFileSync } from 'node:fs';
import postgres from 'postgres';
import { airtableChoices, fromPeople, joinDietary } from '../src/lib/portal/dietary.ts';
import { CURRENT, ROLES_HELD, rolesHeld } from '../src/lib/portal/roleRows.ts';
import { gradTermOf, studiesOf } from '../src/lib/portal/studies.ts';
import { oneRoleATerm, termName } from '../src/lib/portal/involvement.ts';
import { memberTerm } from '../src/lib/portal/reviewCycle.ts';
import { approvedIn, splitForSignOff } from '../src/lib/portal/roleSignOff.ts';
import { leadRow, roleChange, settledRole, settledRows, termOrder } from '../src/lib/portal/roleSync.ts';

const BASE = 'https://api.airtable.com/v0/appsXTn00J4MHSPWb';
const token = process.env.PORTAL_PEOPLE_TOKEN;
if (!token) throw new Error('Set PORTAL_PEOPLE_TOKEN to a token that can read MAIA People.');
const url = process.env.PORTAL_DATABASE_URL ?? readFileSync('.env.local', 'utf8').match(/^PORTAL_DATABASE_URL=(.+)$/m)?.[1];
if (!url) throw new Error('Set PORTAL_DATABASE_URL.');
const local = /@(127\.0\.0\.1|localhost)[:/]/.test(url);
if (!local && !process.argv.includes('--not-local')) throw new Error('That is not a local database. Pass --not-local to change it anyway.');
const write = process.argv.includes('--write');
const add = process.argv.includes('--add');
const termsOnly = process.argv.includes('--terms');
const approved = approvedIn(process.argv);

// MIT terms as MAIA People names them: IAP in January, spring to May, summer to August, fall to December.
const now = new Date();
const yy = String(now.getFullYear()).slice(2);
const TERM = [['IAP', 0], ['SP', 4], ['SU', 7], ['FA', 11]].find(([, last]) => now.getMonth() <= last)[0] + yy;

async function all(table, formula) {
	const rows = [];
	let offset;
	do {
		const page = await fetch(`${BASE}/${table}?pageSize=100${formula ? `&filterByFormula=${encodeURIComponent(formula)}` : ''}${offset ? `&offset=${offset}` : ''}`, { headers: { Authorization: `Bearer ${token}` } }).then(r => {
			if (!r.ok) throw new Error(`Airtable responded ${r.status}`);
			return r.json();
		});
		rows.push(...page.records);
		offset = page.offset;
	} while (offset);
	return rows;
}
const [people, held, accepted, changed] = await Promise.all([
	all('tblNp7yj8b90SOEXk'), all('History', ROLES_HELD),
	// When someone was accepted as a member: there are Member rows for only some terms, so membership
	// is counted from the acceptance as well.
	all('History', `AND(${CURRENT}, {Program} = 'Membership', OR({Kind} = 'Accepted', {Kind} = 'Membership decision email'))`),
	all('History', `FIND('portal/setRole/', {Source Key} & '') = 1`)
]);
const changesOf = new Map();
for (const { fields: f } of changed) {
	const change = roleChange(f);
	if (change) for (const person of f.Person ?? []) changesOf.set(person, [...(changesOf.get(person) ?? []), change]);
}
const acceptedBy = new Map();
for (const { fields: f } of accepted) {
	if (f.Kind === 'Membership decision email' && !/Accepted/.test(f.Detail ?? '')) continue;
	// Whoever is accepted at the end of a term is a member from the next one (memberTerm); any other day is in its own term.
	const starts = f.Date && memberTerm(f.Date).term;
	const term = !f.Date ? f.Term : termOrder(starts) > termOrder(termOfDate(f.Date)) ? starts : termOfDate(f.Date);
	if (term) for (const person of f.Person ?? []) acceptedBy.set(person, [...(acceptedBy.get(person) ?? []), term]);
}

const byKey = new Map();
for (const { id, fields: f } of people) {
	if (f['Merged Into']?.length) continue;
	const keys = [f.Kerberos, f['MIT Email'], f['Personal Email'], ...String(f['Other Emails'] ?? '').split(/[\s,;]+/)].filter(Boolean).map(k => k.toLowerCase());
	for (const key of keys) if (!byKey.has(key)) byKey.set(key, id);
}
const rowsOf = new Map();
for (const f of rolesHeld(held)) {
	for (const person of f.Person) rowsOf.set(person, [...(rowsOf.get(person) ?? []), f]);
}
const record = new Map(people.map(p => [p.id, p.fields]));

function derive(personId) {
	const rows = rowsOf.get(personId) ?? [];
	if (!rows.length) return undefined;
	const now = rows.filter(r => termOrder(r.Term) >= termOrder(TERM));
	const lead = leadRow(rows, TERM);
	const role = lead ? lead.Role.toLowerCase() : rows.some(r => r.Role !== 'Fellow') ? 'member' : 'fellow';
	const settled = settledRole(role, changesOf.get(personId) ?? [], rows.map(r => ({ role: r.Role ?? '', term: r.Term ?? '', created: r.createdTime })), TERM);
	return { role: settled.role, roleSince: settled.change ? settled.change.date : lead ? started(lead) : null, active: now.length > 0, since: firstDates(rows), terms: termsOf(settledRows(rows, changesOf.get(personId) ?? []), acceptedBy.get(personId) ?? []) };
}

const termRank = term => Number(term.slice(-4)) * 10 + ['Winter', 'Spring', 'Summer', 'Fall'].indexOf(term.split(' ')[0]);
// The MAIA People term a date falls in ("2024-11-21" is FA24): January IAP, to May spring, to August summer, then fall.
function termOfDate(date) {
	const month = Number(String(date).slice(5, 7));
	return month ? `${month === 1 ? 'IAP' : month <= 5 ? 'SP' : month <= 8 ? 'SU' : 'FA'}${String(date).slice(2, 4)}` : '';
}
// Spring and fall terms from one term to another, newest first: membership runs through the school year, not IAP or summer.
function schoolTerms(first, last) {
	const out = [];
	for (let year = Number(last.slice(-4)); year >= Number(first.slice(-4)); year--)
		for (const season of ['Fall', 'Spring']) { const term = `${season} ${year}`; if (termRank(term) <= termRank(last) && termRank(term) >= termRank(first)) out.push(term); }
	return out;
}
// The terms of each role someone held, newest first, leaving out IAP (a role is held through a school term). Organizer and
// exec are their own rows. Member runs from their acceptance, or their first row at member level or higher, to their last
// such row, every fall and spring between, since History lists members for only some terms. A term is given to the
// highest role held in it. Null when they held none.
function termsOf(rows, acceptedTerms = []) {
	const out = {};
	const named = role => [...new Set(rows.filter(r => r.Role === role).map(r => termName(r.Term)).filter(term => term && !term.startsWith('Winter')))];
	for (const role of ['Organizer', 'Exec']) {
		const terms = named(role).sort((a, b) => termRank(b) - termRank(a));
		if (terms.length) out[role.toLowerCase()] = terms;
	}
	const held = [...named('Member'), ...named('Organizer'), ...named('Exec')].filter(term => !term.startsWith('Summer')).sort((a, b) => termRank(a) - termRank(b));
	const started = acceptedTerms.map(termName).filter(Boolean).map(term => (term.startsWith('Winter') ? term.replace('Winter', 'Spring') : term.startsWith('Summer') ? term.replace('Summer', 'Fall') : term));
	const first = [...started, ...held].sort((a, b) => termRank(a) - termRank(b))[0];
	const last = held.at(-1) ?? first;
	if (first && last && (held.length || named('Member').length || started.length) && rows.some(r => ['Member', 'Organizer', 'Exec'].includes(r.Role)))
		out.member = schoolTerms(first, termRank(last) >= termRank(first) ? last : first);
	const single = oneRoleATerm(out);
	return Object.keys(single).length ? single : null;
}

// A row's date: Started, or its term's start when undated (a lookup can come back as a list).
function started(row) {
	const value = row.Started ?? row['Term Start'] ?? null;
	return (Array.isArray(value) ? value[0] : value) ?? null;
}
// The earliest date someone held each role or a higher one. Null when they never did.
const AT_LEAST = { member: ['Member', 'Organizer', 'Exec'], organizer: ['Organizer', 'Exec'], exec: ['Exec'] };
function firstDates(rows) {
	const out = {};
	for (const [role, roles] of Object.entries(AT_LEAST)) {
		const dates = rows.filter(r => roles.includes(r.Role)).map(started).filter(Boolean).sort();
		if (dates.length) out[role] = String(dates[0]).slice(0, 10);
	}
	return Object.keys(out).length ? out : null;
}

const sql = postgres(url, { ssl: local ? false : 'require', max: 1 });
const portal = await sql`select id, name, lower(email) as email, role, titles, active, alum, "roleSince", since, terms, dietary, history, year, "gradYear", "gradTerm" from portal.people where id not like 'example-%'`;
const changes = [];
// "Fall 2024" as MAIA People writes it, FA24.
const SEASON = { Spring: 'SP', Summer: 'SU', Fall: 'FA', Winter: 'IAP' };
const backed = (personId, item) => {
	const [, season, year] = String(item.when ?? '').match(/^(Spring|Summer|Fall|Winter) 20(\d\d)$/) ?? [];
	if (!season || !/fellow/i.test(item.what)) return true;
	return (rowsOf.get(personId) ?? []).some(r => r.Term === SEASON[season] + year && (r.Role === 'Fellow' || r.Program));
};
// Postgres keeps a JSON object's keys in its own order, so objects are compared with their keys sorted.
const same = value => JSON.stringify(value, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : v));
const unmatched = [], noRows = [], twice = new Map();
const matched = new Set();
for (const p of portal) {
	const kerberos = p.email.endsWith('@mit.edu') ? p.email.split('@')[0] : undefined;
	const personId = [p.id.toLowerCase(), p.email, kerberos].map(k => k && byKey.get(k)).find(Boolean);
	if (!personId) { unmatched.push(`${p.name} (${p.id}, ${p.role})`); continue; }
	twice.set(personId, [...(twice.get(personId) ?? []), p.id]);
	matched.add(personId);
	const f = record.get(personId);
	const next = { alum: f.Standing === 'Alum' ? true : null };
	const dietary = fromPeople(joinDietary(airtableChoices(f['Dietary Restrictions']), f['Other Dietary Restrictions'] ?? ''), p.dietary);
	if (dietary) next.dietary = dietary;
	const studies = studiesOf(f);
	if (studies.year) Object.assign(next, studies, { gradTerm: gradTermOf(f) });
	const derived = derive(personId);
	if (!derived) noRows.push(`${p.name} (${p.id}, ${f['MAIA ID']})`);
	else if (!p.titles?.includes('Operations')) Object.assign(next, { role: derived.role, roleSince: derived.roleSince, active: derived.active ? null : false });
	else next.active = derived.active ? null : false;
	if (derived) Object.assign(next, { since: derived.since, terms: derived.terms });
	if (p.history?.some(item => !backed(personId, item))) next.history = p.history.filter(item => backed(personId, item));
	// An alum is shown as Alum whatever active says; it is left as it is.
	if (next.alum) delete next.active;
	if (termsOnly) for (const key of Object.keys(next)) if (key !== 'terms') delete next[key];
	const diff = Object.entries(next).filter(([key, value]) => same(p[key] ?? null) !== same(value ?? null));
	if (diff.length) changes.push({ p, diff: Object.fromEntries(diff) });
}

const split = changes.map(({ p, diff }) => ({ p, ...splitForSignOff(p.id, diff, approved) }));
const summary = new Map(), waiting = new Map();
function note(into, p, diff) {
	for (const [key, value] of Object.entries(diff)) {
		const shown = v => (v && typeof v === 'object' ? Object.entries(v).map(([k, d]) => `${k} ${d}`).join(', ') : v) ?? '—';
		const label = key === 'dietary' ? 'dietary filled' : key === 'history' ? 'history: a fellowship MAIA People does not hold is removed' : `${key}: ${shown(p[key])} → ${shown(value)}`;
		into.set(label, [...(into.get(label) ?? []), key === 'dietary' ? p.id : `${p.name} (${p.id})`]);
	}
}
for (const one of split) { note(summary, one.p, one.write); note(waiting, one.p, one.waiting); }
const list = found => { for (const [label, who] of [...found].sort()) console.log(`${label}: ${who.length}${label === 'dietary filled' ? '' : `\n  ${who.join('\n  ')}`}`); };
list(summary);
if (waiting.size) { console.log('\nWaiting for David, not written:'); list(waiting); console.log(''); }
const dupes = [...twice].filter(([, ids]) => ids.length > 1);
if (dupes.length) console.log(`One MAIA People record, more than one portal account: ${dupes.length}\n  ${dupes.map(([id, ids]) => `${record.get(id)['MAIA ID']}: ${ids.join(', ')}`).join('\n  ')}`);
if (unmatched.length) console.log(`In the portal, not found in MAIA People: ${unmatched.length}\n  ${unmatched.join('\n  ')}`);
if (noRows.length) console.log(`In MAIA People with no role in History (portal role kept): ${noRows.length}\n  ${noRows.join('\n  ')}`);
const missing = [...rowsOf].filter(([id, rows]) => !matched.has(id) && rows.some(r => r.Term === TERM) && record.get(id) && !record.get(id)['Merged Into']?.length && !['Removed', 'Banned'].includes(record.get(id).Standing));
if (missing.length) console.log(`In MAIA People this term (${TERM}), not in the portal: ${missing.length}\n  ${missing.map(([id]) => `${record.get(id)['Full Name']} (${record.get(id)['MAIA ID']})`).join('\n  ')}`);

// This term's people the portal lacks, as the portal would hold them: id from Kerberos or the address.
const ids = new Set(portal.map(p => p.id));
const fresh = !add || termsOnly ? [] : missing.flatMap(([id]) => {
	const f = record.get(id);
	const email = (f['MIT Email'] ?? f['Personal Email'] ?? '').toLowerCase();
	if (!email || !f['Full Name']) return [];
	let pid = (f.Kerberos ?? email.split('@')[0]).toLowerCase().replace(/[^a-z0-9._-]/g, '');
	while (ids.has(pid)) pid += '2';
	ids.add(pid);
	const derived = derive(id);
	return [{ id: pid, name: f['Full Name'].trim(), email, role: derived.role, roleSince: derived.roleSince, since: derived.since ? sql.json(derived.since) : null, terms: derived.terms ? sql.json(derived.terms) : null, ...studiesOf(f), course: String(f['Field of Study'] ?? ''), joined: '' }];
});
const added = fresh.filter(p => approved.has(p.id));
const says = people => people.map(p => `${p.name} (${p.id}, ${p.role})`).join(', ');
if (added.length) console.log(`${write ? 'Adding' : 'Would add'}: ${says(added)}`);
if (fresh.length > added.length) console.log(`Waiting for David, not added: ${says(fresh.filter(p => !approved.has(p.id)))}`);

const writes = split.filter(one => Object.keys(one.write).length);
if (write) {
	await sql.begin(async tx => {
		for (const p of added) await tx`insert into portal.people ${tx(p)}`;
		for (const { p, write: diff } of writes) {
			for (const [key, value] of Object.entries(diff)) await tx`update portal.people set ${tx(key)} = ${(key === 'since' || key === 'terms' || key === 'history') && value ? tx.json(value) : value} where id = ${p.id}`;
		}
	});
	console.log(`Wrote ${writes.length} people.`);
} else console.log(`${writes.length} people would change with --write; ${split.filter(one => Object.keys(one.waiting).length).length} have a change waiting for David.`);
await sql.end();
