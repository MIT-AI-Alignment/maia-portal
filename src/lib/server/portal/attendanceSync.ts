// Keeps attendance the same in the three places that hold it. Each run brings this term's weekly forms from the AISF
// base into the portal. Once a day it also takes earlier terms' sessions from the History table of MAIA People, writes this
// term's back to it (in place while the term runs, and as a new row that replaces the old one once it is over: roleRows.ts), and saves what a person has to settle for Admin > Checks (portal.attendance_checks).
// The base is this term's: set FORMS and COHORTS (aisfAttendance.ts) when a new term's base is made.
//   PORTAL_AISF_TOKEN, or another of the portal's Airtable tokens that can open the base; PORTAL_PEOPLE_TOKEN for MAIA People
import { env } from '$env/dynamic/private';
import { correctedHistory, planForms, weekList, type Counted, type Fellow, type Finding, type FormRow } from '$lib/portal/attendanceSync';
import { shortTerm } from '$lib/portal/history';
import { TERM, isExample, type Person, type WeeklyForm } from '$lib/portal/model';
import { dayKey } from '$lib/portal/format';
import { ROLES_HELD, fellowDetail, replacing, termOver } from '$lib/portal/roleRows';
import { COHORTS } from './aisfAttendance';
import { sql } from './db';
import { fillPersonColumns } from './personColumn';

const FORMS = 'appl0nOt45L6eUfMu', FORMS_TABLE = 'Weekly attendance & feedback';
const MAIA_PEOPLE = 'appsXTn00J4MHSPWb';

async function read(base: string, table: string, tokens: (string | undefined)[], params: Record<string, string> = {}, fields: string[] = []): Promise<FormRow[]> {
	let refused = 'no token';
	for (const token of new Set(tokens.filter(Boolean))) {
		const rows: FormRow[] = [];
		let offset: string | undefined;
		do {
			const url = new URL(`https://api.airtable.com/v0/${base}/${encodeURIComponent(table)}`);
			for (const [key, value] of Object.entries({ pageSize: '100', ...params, ...(offset ? { offset } : {}) })) url.searchParams.set(key, value);
			for (const field of fields) url.searchParams.append('fields[]', field);
			const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20000) });
			if ([401, 403, 404].includes(response.status)) { refused = String(response.status); break; }
			if (!response.ok) throw new Error(`Airtable responded ${response.status} for ${table}`);
			const page = (await response.json()) as { records: FormRow[]; offset?: string };
			rows.push(...page.records);
			offset = page.offset;
			if (!offset) return rows;
		} while (offset);
	}
	throw new Error(`Airtable refused ${table}: ${refused}`);
}

async function write(method: 'PATCH' | 'POST', table: string, records: (FormRow | Omit<FormRow, 'id'>)[]) {
	for (let at = 0; at < records.length; at += 10) {
		const response = await fetch(`https://api.airtable.com/v0/${MAIA_PEOPLE}/${encodeURIComponent(table)}`, {
			method, headers: { Authorization: `Bearer ${env.PORTAL_PEOPLE_TOKEN}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(20000), body: JSON.stringify({ records: records.slice(at, at + 10) })
		});
		if (!response.ok) throw new Error(`Airtable responded ${response.status} writing ${table}`);
	}
}

const low = (value: unknown) => String(value ?? '').trim().toLowerCase();
const addressesOf = (f: Record<string, unknown>) => [f['MIT Email'], f['Personal Email'], ...String(f['Other Emails'] ?? '').split(/[\s,;]+/), f.Kerberos && `${f.Kerberos}@mit.edu`].map(low).filter(Boolean);
/** Each address and whose it is; null for one that two hold. */
function index<T>(pairs: [string, T][]) {
	const found = new Map<string, T | null>();
	for (const [address, whose] of pairs) found.set(address, found.has(address) && found.get(address) !== whose ? null : whose);
	return found;
}

export type AttendanceRun = { forms: number; moved: number; history: number; counts: number; findings: number; filled: number; added: number };

export async function syncAttendance(whole: boolean): Promise<AttendanceRun> {
	const db = sql();
	const [rows, records] = await Promise.all([
		read(FORMS, FORMS_TABLE, [env.PORTAL_AISF_TOKEN, env.PORTAL_FORMS_TOKEN, env.PORTAL_REVIEW_TOKEN, env.PORTAL_PEOPLE_TOKEN]),
		read(MAIA_PEOPLE, 'People', [env.PORTAL_PEOPLE_TOKEN], {}, ['MAIA ID', 'Full Name', 'MIT Email', 'Personal Email', 'Other Emails', 'Kerberos', 'Merged Into'])
	]);
	const people = (await db<(Fellow & { history: Person['history'] | null })[]>`select id, name, email, "cohortId", history from portal.people`).filter(p => !isExample(p.id));
	const mine = index(people.map(p => [low(p.email), p.id]));
	// A MAIA People record stands for a portal account when one of its addresses is that account's.
	const recordOf = index(records.filter(r => !(r.fields['Merged Into'] as unknown[] | undefined)?.length).flatMap(r => addressesOf(r.fields).map((address): [string, FormRow] => [address, r])));
	const accountOf = new Map<string, string>();
	for (const p of people) { const record = recordOf.get(low(p.email)); if (record) accountOf.set(record.id, p.id); }
	const addresses = new Map<string, string | null>([...recordOf].map(([address, record]) => [address, (record && accountOf.get(record.id)) ?? null]));
	for (const [address, id] of mine) addresses.set(address, id);

	const byMaiaId = new Map(records.flatMap((r): [string, string][] => { const id = accountOf.get(r.id), maiaId = String(r.fields['MAIA ID'] ?? ''); return id && maiaId ? [[maiaId, id]] : []; }));

	const byRecord = Object.fromEntries(Object.entries(COHORTS).map(([id, record]) => [record, id]));
	const plan = await db.begin(async tx => {
		const held = await tx<WeeklyForm[]>`select id, "personId", week, "cohortId", session, readings, facilitation, takeaway, improve, vibes, at from portal.forms where id like 'rec%'`;
		const plan = planForms(rows, held, addresses, people, byRecord, byMaiaId);
		const home = new Map(people.map(p => [p.id, p.cohortId]));
		for (const form of [...plan.drop, ...held.filter(old => plan.put.some(form => form.id === old.id))]) {
			await tx`delete from portal.forms where id = ${form.id}`;
			await tx`delete from portal.register where "personId" = ${form.personId} and week = ${form.week} and by = 'weekly-form'`;
		}
		for (const f of plan.put) {
			await tx`insert into portal.forms (id, "personId", week, "cohortId", session, readings, facilitation, takeaway, improve, vibes, at)
				values (${f.id}, ${f.personId}, ${f.week}, ${f.cohortId}, ${f.session}, ${f.readings}, ${f.facilitation}, ${f.takeaway}, ${f.improve}, ${f.vibes ?? null}, ${f.at})`;
		}
		// A mark made by hand wins over what the form implies.
		for (const f of plan.put) await tx`insert into portal.register ("personId", week, status, by) values (${f.personId}, ${f.week}, ${f.cohortId === home.get(f.personId) ? 'present' : 'makeup'}, 'weekly-form') on conflict do nothing`;
		return plan;
	});
	const columns = await fillPersonColumns(records);
	const findings: Finding[] = [...plan.unsettled, ...columns.findings];
	const run: AttendanceRun = { forms: plan.put.length, moved: plan.drop.length, history: 0, counts: 0, findings: findings.length, filled: columns.filled, added: columns.added };
	if (!whole) return run;

	const term = shortTerm(TERM.label);
	const fellows = await read(MAIA_PEOPLE, 'History', [env.PORTAL_PEOPLE_TOKEN], { filterByFormula: `AND({Program} = 'AISF', {Role} = 'Fellow', ${ROLES_HELD})` });
	const nameOf = new Map(records.map(r => [r.id, String(r.fields['Full Name'] ?? '')]));
	const now = new Map<string, Set<number>>();
	for (const { personId, week } of await db<{ personId: string; week: number }[]>`select "personId", week from portal.forms union select "personId", week from portal.register where status = 'present' and by = 'airtable'`) {
		if (week >= 1 && week <= TERM.weeks) now.set(personId, (now.get(personId) ?? new Set()).add(week));
	}
	const counted = new Map<string, Counted[]>();
	const changed: { row: FormRow; fields: Record<string, unknown> }[] = [];
	for (const row of fellows) {
		const person = accountOf.get((row.fields.Person as string[] | undefined)?.[0] ?? '');
		const weeks = weekList(row.fields['Weeks Attended']), sessions = Number(row.fields['Sessions Attended']) || undefined;
		const name = nameOf.get((row.fields.Person as string[] | undefined)?.[0] ?? '') || 'A row with no name';
		if (row.fields.Term !== term) {
			if (weeks.length && sessions !== weeks.length) findings.push({ what: name, detail: `MAIA People counts ${sessions ?? 'no'} sessions but lists ${weeks.length} weeks.` });
			if (person) counted.set(person, [...(counted.get(person) ?? []), { term: String(row.fields.Term), weeks, sessions }]);
			continue;
		}
		const here = person ? [...(now.get(person) ?? [])].sort((a, b) => a - b) : [];
		if (here.join() === weeks.join() && (sessions ?? 0) === here.length) continue;
		// More sessions are written. Fewer may mean a form filed under someone else, so a person looks.
		if (here.length && weeks.every(week => here.includes(week))) changed.push({ row, fields: { 'Sessions Attended': here.length, 'Weeks Attended': here.join(', '), Detail: fellowDetail(here.length) } });
		else if (weeks.length) findings.push({ what: name, detail: `MAIA People has weeks ${weeks.join(', ')}. The portal has ${here.length ? `weeks ${here.join(', ')}` : 'none'}.` });
	}
	// A term's one row fills up week by week while it runs. After that it is settled, and a correction is a new row.
	if (termOver(term, dayKey(new Date()))) await write('POST', 'History', changed.map(({ row, fields }) => ({ fields: replacing(row, fields, new Date().toISOString()) })));
	else await write('PATCH', 'History', changed.map(({ row, fields }) => ({ id: row.id, fields })));
	run.counts = changed.length;
	for (const p of people) {
		const next = correctedHistory(p.history ?? [], counted.get(p.id) ?? []);
		if (!next) continue;
		await db`update portal.people set history = ${db.json(next as never)} where id = ${p.id}`;
		run.history++;
	}
	run.findings = findings.length;
	await db`insert into portal.attendance_checks (findings) values (${db.json(findings as never)})`;
	await db`delete from portal.attendance_checks where at < now() - interval '60 days'`;
	return run;
}

/** What the last daily check found. Null before the first one. */
export async function lastCheck(): Promise<{ at: string; findings: Finding[] } | null> {
	const [row] = await sql()<{ at: Date; findings: Finding[] }[]>`select at, findings from portal.attendance_checks order by at desc limit 1`;
	return row ? { at: row.at.toISOString(), findings: row.findings } : null;
}
