// Dietary restrictions, class year and graduation year live in MAIA People (Airtable), which is the ground truth for them.
// How someone wants to be notified, and their phone number, are set in the portal and copied to MAIA People's
// Notifications and Phone fields; nothing in those is read back.
// A change made on the Account page is written there straight away; what the base holds is
// brought into the portal at most every ten minutes, when someone opens it.
//   PORTAL_PEOPLE_TOKEN  a personal access token that can read and write records in MAIA People
// Without it nothing is sent or read, and the portal keeps what people typed.
import { env } from '$env/dynamic/private';
import { airtableChoices, fromPeople, joinDietary, splitDietary } from '$lib/portal/dietary';
import { CONTACT, isExample, type Contact } from '$lib/portal/model';
import { applicantPast, programName, termCode, type HistoryFields, type PastLine } from '$lib/portal/applicantPast';
import { studyFields } from '$lib/portal/studies';
import type { DayAt } from '$lib/portal/ownPast';
import { CURRENT } from '$lib/portal/roleRows';
import type { DecisionEmails } from '$lib/portal/memberApps';
import { sql } from './db';

const PEOPLE = 'https://api.airtable.com/v0/appsXTn00J4MHSPWb/tblNp7yj8b90SOEXk';
const FIELDS = ['Kerberos', 'MIT Email', 'Personal Email', 'Other Emails', 'Dietary Restrictions', 'Other Dietary Restrictions'];
type Row = { id: string; fields: Record<string, string | undefined> & { 'Dietary Restrictions'?: string | string[] } };

export const headers = () => ({ Authorization: `Bearer ${env.PORTAL_PEOPLE_TOKEN}`, 'Content-Type': 'application/json' });
export const quote = (value: string) => `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const addresses = (row: Row) => [row.fields['MIT Email'], row.fields['Personal Email'], ...(row.fields['Other Emails'] ?? '').split(/[\s,;]+/)].filter(Boolean).map(address => address!.toLowerCase());

async function rows(formula: string, fields = FIELDS) {
	const found: Row[] = [];
	let offset: string | undefined;
	do {
		const url = new URL(PEOPLE);
		url.searchParams.set('filterByFormula', formula);
		for (const field of fields) url.searchParams.append('fields[]', field);
		if (offset) url.searchParams.set('offset', offset);
		const response = await fetch(url, { headers: headers(), signal: AbortSignal.timeout(15000) });
		if (!response.ok) throw new Error(`Airtable responded ${response.status}`);
		const page = (await response.json()) as { records: Row[]; offset?: string };
		found.push(...page.records);
		offset = page.offset;
	} while (offset);
	return found;
}

/** The MAIA People records for a portal account: by Kerberos, MIT Email, Personal Email or any of its Other Emails,
 * leaving out rows merged into another. An address that is a record's own beats the same address among another's other emails. */
export async function recordsOf(person: { id: string; email: string }, extra: string[] = []) {
	const kerberos = (person.email.endsWith('@mit.edu') ? person.email.split('@')[0] : person.id).toLowerCase();
	const found = (await rows(
		`OR(LOWER({Kerberos}) = ${quote(kerberos)}, LOWER({MIT Email}) = ${quote(person.email)}, LOWER({Personal Email}) = ${quote(person.email)}, FIND(${quote(person.email)}, LOWER({Other Emails} & '')))`,
		[...FIELDS, 'Merged Into', ...extra]
	)).filter(row => !row.fields['Merged Into']?.length && (row.fields.Kerberos?.toLowerCase() === kerberos || addresses(row).includes(person.email)));
	const own = found.filter(row => row.fields.Kerberos?.toLowerCase() === kerberos || [row.fields['MIT Email'], row.fields['Personal Email']].some(value => value?.toLowerCase() === person.email));
	return found.length > 1 && own.length === 1 ? own : found;
}

/** Write one person's dietary restrictions to their MAIA People record, found by Kerberos or email, and with
 * `studies` their degree, class year and graduation year, which they have just changed. */
export async function pushProfile(personId: string, studies: boolean): Promise<void> {
	if (!env.PORTAL_PEOPLE_TOKEN || isExample(personId)) return;
	try {
		const [person] = await sql()<{ id: string; email: string; dietary: string | null; year: string; gradYear: number | null; gradTerm: 'December' | null }[]>`select id, lower(email) as email, dietary, year, "gradYear", "gradTerm" from portal.people where id = ${personId}`;
		if (!person) return;
		const match = await recordsOf(person);
		if (match.length !== 1) {
			console.error(`Profile not written to MAIA People: ${match.length} records match ${person.id}`);
			return;
		}
		const { choices, other } = splitDietary(person.dietary ?? '');
		const write = (choice: string[] | string | null, rest: string) => fetch(`${PEOPLE}/${match[0].id}`, {
			method: 'PATCH', headers: headers(), signal: AbortSignal.timeout(15000),
			// typecast adds a choice the field does not list yet.
			body: JSON.stringify({ typecast: true, fields: { 'Dietary Restrictions': choice, 'Other Dietary Restrictions': rest, ...(studies ? studyFields(person.year, person.gradYear, person.gradTerm) : {}) } })
		});
		let response = await write(choices, other);
		// While the field still takes one choice, the first goes there and the others join the line for anything else.
		if (response.status === 422) response = await write(choices[0] ?? null, [...choices.slice(1), other].filter(Boolean).join(', '));
		if (!response.ok) throw new Error(`Airtable responded ${response.status}`);
	} catch (problem) {
		console.error('Writing a profile to MAIA People failed', problem);
	}
}

/** Write one kind of detail someone set in the portal to their MAIA People record, found by Kerberos or email. Each kind
 * is kept apart from pushProfile and from the others, so a refusal of one can't stop the rest. */
async function pushDetail(personId: string, what: string, fields: (person: { channelsOff: string[] | null; phone: string | null }) => Record<string, unknown>): Promise<void> {
	if (!env.PORTAL_PEOPLE_TOKEN || isExample(personId)) return;
	try {
		const [person] = await sql()<{ id: string; email: string; channelsOff: string[] | null; phone: string | null }[]>`select id, lower(email) as email, "channelsOff", phone from portal.people where id = ${personId}`;
		if (!person) return;
		const match = await recordsOf(person);
		if (match.length !== 1) {
			console.error(`${what} not written to MAIA People: ${match.length} records match ${person.id}`);
			return;
		}
		const response = await fetch(`${PEOPLE}/${match[0].id}`, {
			method: 'PATCH', headers: headers(), signal: AbortSignal.timeout(15000),
			body: JSON.stringify({ typecast: true, fields: fields(person) })
		});
		if (!response.ok) throw new Error(`Airtable responded ${response.status}`);
	} catch (problem) {
		console.error(`${what} not written to MAIA People`, problem);
	}
}

/** How someone wants to be notified (the portal's Email and Slack boxes), to the "Notifications" field. */
export const pushNotifications = (personId: string) => pushDetail(personId, 'Notifications', person => ({
	Notifications: (Object.entries(CONTACT) as [Contact, string][]).filter(([channel]) => !person.channelsOff?.includes(channel)).map(([, label]) => label)
}));

/** Someone's phone number, to the "Phone" field; one they removed is cleared there too. */
export const pushPhone = (personId: string) => pushDetail(personId, 'Phone number', person => ({ Phone: person.phone || null }));

const EVERY = 10 * 60 * 1000;
let last = 0;
let running: Promise<void> | undefined;

/** Bring what MAIA People holds into the portal. A blank there leaves the portal's line alone. */
export function pullDietary(): Promise<void> | undefined {
	if (!env.PORTAL_PEOPLE_TOKEN || Date.now() - last < EVERY) return running;
	last = Date.now();
	running = (async () => {
		try {
			const said = await rows(`OR({Dietary Restrictions}, {Other Dietary Restrictions})`);
			const db = sql();
			const people = await db<{ id: string; email: string; dietary: string | null }[]>`select id, lower(email) as email, dietary from portal.people where id not like 'example-%'`;
			const byKey = new Map<string, (typeof people)[number]>();
			for (const p of people) {
				byKey.set(p.email, p);
				byKey.set(p.id.toLowerCase(), p);
				if (p.email.endsWith('@mit.edu')) byKey.set(p.email.split('@')[0], p);
			}
			for (const row of said) {
				const person = [row.fields.Kerberos?.toLowerCase(), ...addresses(row)].map(key => key && byKey.get(key)).find(Boolean);
				const line = fromPeople(joinDietary(airtableChoices(row.fields['Dietary Restrictions']), row.fields['Other Dietary Restrictions'] ?? ''), person ? person.dietary : null);
				if (person && line && line !== (person.dietary ?? '')) await db`update portal.people set dietary = ${line} where id = ${person.id}`;
			}
		} catch (problem) {
			console.error('Reading dietary restrictions from MAIA People failed', problem);
		}
	})();
	return running;
}

/** The membership decision emails MAIA People records, one line each ("2025-09-03 14:02 EDT · Accepted · ... · to a@b"),
 * filed under every address of the person and the address each went to. Empty without the token. */
export async function decisionEmails(): Promise<DecisionEmails> {
	const found: DecisionEmails = new Map();
	if (!env.PORTAL_PEOPLE_TOKEN) return found;
	const said = await rows(`{Membership Decision Emails} != ''`, [...FIELDS, 'Membership Decision Emails']);
	for (const row of said) {
		for (const line of (row.fields['Membership Decision Emails'] ?? '').split('\n')) {
			const at = line.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
			if (!at) continue;
			const email = { at, accepted: / · Accepted/.test(line) };
			const to = line.match(/ · to (\S+)/)?.[1]?.toLowerCase();
			for (const address of new Set([...addresses(row), ...(to ? [to] : [])])) found.set(address, [...(found.get(address) ?? []), email]);
		}
	}
	return found;
}

/** One row of MAIA People's History table: something that happened to a person, from the old bases or since. */
export type HistoryRow = { kind: string; program?: string; term?: string; date?: string; detail?: string; weeks?: string; source?: string; link?: string };

/** The MAIA People record that has this address. Null when it matches no record, or more than one. */
async function recordAt(email: string, extra: string[] = []): Promise<Row | null> {
	if (!env.PORTAL_PEOPLE_TOKEN) return null;
	const address = email.toLowerCase();
	const kerberos = address.endsWith('@mit.edu') ? address.split('@')[0] : '';
	const match = (await rows(
		`OR(LOWER({MIT Email}) = ${quote(address)}, LOWER({Personal Email}) = ${quote(address)}, FIND(${quote(address)}, LOWER({Other Emails} & ''))${kerberos ? `, LOWER({Kerberos}) = ${quote(kerberos)}` : ''})`,
		[...FIELDS, 'MAIA ID', 'Merged Into', ...extra]
	)).filter(row => !row.fields['Merged Into']?.length && ((kerberos && row.fields.Kerberos?.toLowerCase() === kerberos) || addresses(row).includes(address)));
	// An address listed as someone's own beats the same address among another record's other emails.
	const own = match.filter(row => [row.fields['MIT Email'], row.fields['Personal Email']].some(value => value?.toLowerCase() === address));
	const one = match.length === 1 ? match : own.length === 1 ? own : [];
	return one[0] ?? null;
}

/** The MAIA ID of the MAIA People record that has this address. Null when it matches no record, or more than one. */
export const maiaIdOf = async (email: string): Promise<string | null> => (await recordAt(email))?.fields['MAIA ID'] ?? null;

/** A History row's detail without where the row was copied from ("from Ops Hub Program History"). */
export const plainDetail = (detail?: string) =>
	detail?.replace(/,?\s*\b(?:copied |taken )?from (?:the )?(?:Ops Hub|MAIA People|Permanent Tables|Program History|Involvement)\b[^,.;]*/gi, '').replace(/\s+([,.;])/g, '$1').trim() || undefined;

/** The name of the Drive document a History row came from ("[AISF FA26] Cohort"); empty for a row from a base. */
const docName = (f: Record<string, string | undefined>) => {
	const said = [f['Source Base'], f['Source Table']].filter(Boolean).join(' / ');
	return /^Drive\b/i.test(said) ? said.replace(/^Drive\s*[:/]?\s*(?:\/\s*)?/i, '') || 'Document' : '';
};

/** Slack channel membership is not history, and Ops Hub enrollments repeat the AISF base's own rows. */
const leftOut = (f: Record<string, string | undefined>) =>
	(f['Source Base'] ?? '').startsWith('Slack') || (f['Source Base'] === 'MAIA Ops Hub' && f['Source Table'] === 'Enrollments');

/** Everything the History table holds for the MAIA People record that has this address, oldest first.
 * Null when that address matches no record, or matches more than one. */
export async function personHistory(email: string): Promise<{ maiaId: string; rows: HistoryRow[] } | null> {
	if (!env.PORTAL_PEOPLE_TOKEN) return null;
	const maiaId = await maiaIdOf(email);
	return maiaId ? { maiaId, rows: await historyOf(maiaId) } : null;
}

type Cells = Record<string, string | undefined>;

/** Every record of a table in MAIA People that a formula picks. Sent as a POST, since a formula can be long. */
async function picked(table: string, formula: string, fields: string[]): Promise<Cells[]> {
	const found: Cells[] = [];
	let offset: string | undefined;
	do {
		const response = await fetch(`https://api.airtable.com/v0/appsXTn00J4MHSPWb/${encodeURIComponent(table)}/listRecords`, {
			method: 'POST', headers: headers(), signal: AbortSignal.timeout(15000),
			body: JSON.stringify({ filterByFormula: formula, fields, ...(offset ? { offset } : {}) })
		});
		if (!response.ok) throw new Error(`Airtable responded ${response.status}`);
		const page = (await response.json()) as { records: { fields: Cells }[]; offset?: string };
		found.push(...page.records.map(record => record.fields));
		offset = page.offset;
	} while (offset);
	return found;
}

/** Everything the History table holds under one MAIA ID, oldest first. */
export async function historyOf(maiaId: string): Promise<HistoryRow[]> {
	const found = await picked('History', `AND({Person} = ${quote(maiaId)}, ${CURRENT})`, ['Kind', 'Program', 'Term', 'Date', 'Detail', 'Weeks Attended', 'Source Base', 'Source Table', 'Source Record']);
	return found.filter(f => !leftOut(f)).map(f => ({
		kind: f.Kind ?? 'Other', program: f.Program, term: f.Term, date: f.Date, detail: plainDetail(f.Detail), weeks: f['Weeks Attended'],
		// Which base or table a row came from is not shown; a document it points to is, by its name.
		...(docName(f) && f['Source Record'] ? { source: docName(f), link: f['Source Record'] } : {})
	}));
}

/** What an applicant did with MAIA before, read now: the lines applicantPast.ts keeps, leaving out those that cannot
 * be theirs or are still to be confirmed. `applied` is the day they applied. Null when no one record has the address. */
export async function applicantHistory(email: string, applied: string): Promise<PastLine[] | null> {
	const record = await recordAt(email, ['Degree Type', 'Class Year', 'Expected Grad Year']);
	const maiaId = record?.fields['MAIA ID'];
	if (!record || !maiaId) return null;
	const found = (await picked('History', `AND({Person} = ${quote(maiaId)}, ${CURRENT})`, ['Kind', 'Program', 'Term', 'Date', 'Detail', 'Weeks Attended', 'Source Base', 'Source Table', 'Source Key'])).filter(f => !leftOut(f));
	const keys = found.map(f => f['Source Key']).filter((key): key is string => !!key);
	const review = keys.length ? await picked('Match review', `AND({Status} != 'Confirmed same person', OR(${keys.map(key => `{Source Key} = ${quote(key)}`).join(', ')}))`, ['Source Key']) : [];
	return applicantPast(record, found as HistoryFields[], termCode(applied), new Set(review.map(f => f['Source Key'] ?? ''))).past;
}

/** The days someone came to an event or meeting, from MAIA People's Attendance table; AISF sessions are told elsewhere. Empty when no one record has the address. */
export async function daysAttended(email: string): Promise<DayAt[]> {
	const maiaId = await maiaIdOf(email);
	if (!maiaId) return [];
	const found = await picked('Attendance', `AND(FIND(${quote(maiaId)}, ARRAYJOIN({Person})), {Kind} != 'AISF session')`, ['Program', 'Date', 'Term']);
	return found.flatMap(f => (f.Program && f.Date ? [{ what: programName(f.Program), when: f.Term ?? termCode(f.Date), day: f.Date }] : []));
}
