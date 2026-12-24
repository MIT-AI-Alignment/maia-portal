// Fills the Person column, the MAIA ID of whoever a row is about, in the tables outside MAIA People that hold people. Those
// tables can't link to MAIA People, which is another base, so the ID is kept as text. It runs with the attendance sync,
// every two hours, and needs no automation in any of the bases.
// A new term's AISF base: add its Person columns and list it in TABLES. The key must be able to edit the base.
import { env } from '$env/dynamic/private';
import type { Finding, FormRow } from '$lib/portal/attendanceSync';
import { idsByAddress, planPerson, type PersonRow } from '$lib/portal/personColumn';
import { addPerson } from './execNotes';

type Table = { where: string; base: string; table: string; person: string; emails: string[]; name: string; adds?: boolean };
const OPERATIONS = 'app1M6JuPzwIFSo00', FALL = 'appl0nOt45L6eUfMu', SPRING = 'appIx2NEwPv0Yzjpz';
/** Field ids, so a renamed column keeps working. A referral has two people, so its table is here twice. */
const TABLES: Table[] = [
	{ where: 'Membership Applications', base: OPERATIONS, table: 'tblwEYXTh6rv378Ga', person: 'fldJFRKZmGhnsAlHX', emails: ['fldgNZ4iL7D8DfAlf'], name: 'fldQztCgQ27cavGGN', adds: true },
	{ where: 'Member Check-ins', base: OPERATIONS, table: 'tblfa5mouDg0ujCqn', person: 'fldSGZOB3rf0PEpUm', emails: ['fldMKPuBv0U7rYPWe'], name: 'fldoIV4pUMZus590k' },
	{ where: 'Reimbursements', base: OPERATIONS, table: 'tblS6qESExhgA4G0R', person: 'fldfaIQLB1qQbwNeU', emails: ['fldrszq41ZHdDYBYb'], name: 'fldAlcmVwpERRNk4G' },
	{ where: 'Conference Travel Requests', base: OPERATIONS, table: 'tblTc4KXdZDKwzJIz', person: 'fldlSogtFjOBLC5q2', emails: ['fld7j3aqZkJeQxZvM'], name: 'fld2IaTr2CoU6oHV4' },
	{ where: 'Organizing Interest', base: OPERATIONS, table: 'tblvxmv3CfqofmBeh', person: 'flddavvELHT9qNwU2', emails: ['fld0Ay4DlvdCP3X2V'], name: 'fldEXIe3QkxQ3s9xS' },
	{ where: 'AISF Referrals', base: OPERATIONS, table: 'tblXb1EOPIgBc4sQd', person: 'fld7h3wKNvRIBFdis', emails: ['fldATObfFxoA82tAm'], name: 'fldfU0SagrvknQmtL' },
	{ where: 'AISF Referrals, the person referred', base: OPERATIONS, table: 'tblXb1EOPIgBc4sQd', person: 'fldWlyXeLzRBNHnhK', emails: ['fldGuxYfgYvAgrBFL'], name: 'fldBWXAExg1IBdGWq' },
	{ where: 'Membership Referrals', base: OPERATIONS, table: 'tblRMRjTyw8IwFF3C', person: 'fldqKpdP7nYtC83z1', emails: ['fldlB4JZuHXrhlosO'], name: 'fld2H5Q5c28m7imC1' },
	{ where: 'Membership Referrals, the person referred', base: OPERATIONS, table: 'tblRMRjTyw8IwFF3C', person: 'fldjXWsaCnCwTn9X1', emails: ['fldqbx5CkECOD3JsY'], name: 'fldQFXDgQL6VhJ6lD' },
	{ where: 'AISF Fellow Referrals', base: OPERATIONS, table: 'tblNtZYNyU0WOytqR', person: 'fldoy9PlF5zP7ZChC', emails: ['fldxScFjitHYE4quB'], name: 'fldOhXooSZ63x3MCk' },
	{ where: 'AISF Fellow Referrals, the fellow', base: OPERATIONS, table: 'tblNtZYNyU0WOytqR', person: 'fldkSD5f5omFjzuFN', emails: ['fldqJn3QXXXVJiq6q'], name: 'fldRieqqoKBUtfXNR' },
	{ where: 'Portal Support', base: OPERATIONS, table: 'tblLe6zTPDwPW3oS1', person: 'fldWDs1vTgRF2wFSR', emails: ['fldK7QQshPDBQDzhI'], name: 'fldUpwhNBa4k4bC17' },
	{ where: 'AISF Fall 2026, Facilitators', base: FALL, table: 'tblBicmxQS8A60Q82', person: 'fldYuqhLCa03KI7uK', emails: ['fldZlIuQMXtIV9L4t', 'fldFSWsa0RtSX4oA7'], name: 'fldk6aLFKlZs44F2Y' },
	{ where: 'AISF Fall 2026, Applications', base: FALL, table: 'tblhwLHJncGrppko3', person: 'fldPhQw2M5cZ17oEx', emails: ['fld0ANKmiSSKQB2Xm'], name: 'fldtxIZCE5x0aFVdy' },
	{ where: 'AISF Fall 2026, Acceptance & Logistics', base: FALL, table: 'tblrMVbtqhsmzoGyK', person: 'fldch3XLveZ6ZVQbC', emails: ['fldhF6NnJiOhfWaqc'], name: 'fldE6GvAU2vjfcLvO' },
	{ where: 'AISF Fall 2026, Weekly attendance & feedback', base: FALL, table: 'tblyneO97izqnzIcE', person: 'fldDrmlkLpmM6t1Mq', emails: ['fldkiztT0hMbPtnyA'], name: 'fldzs5SWqOObrpPX2' },
	{ where: 'AISF Fall 2026, Facilitator reflections', base: FALL, table: 'tblSv5mNKjL7NUaUy', person: 'fldNlSLJzDopNJfJ7', emails: ['fldPtIdMg8wFTze60'], name: 'fldQ45XQykok50XLJ' },
	{ where: 'AISF Fall 2026, Make-ups', base: FALL, table: 'tblWA4AY4s56Wmis6', person: 'fldzNuyVeDm9yM6KK', emails: ['fld2q0Lf3lyTw5Oc0'], name: 'flddFiuPW30mgPRQt' },
	{ where: 'AISF Spring 2027, Facilitators', base: SPRING, table: 'tblBicmxQS8A60Q82', person: 'fldMJRqXmLdg3lhmE', emails: ['fldZlIuQMXtIV9L4t', 'fldFSWsa0RtSX4oA7'], name: 'fldk6aLFKlZs44F2Y' },
	{ where: 'AISF Spring 2027, Applications', base: SPRING, table: 'tblhwLHJncGrppko3', person: 'fld81SqTG3AtD8OBY', emails: ['fld0ANKmiSSKQB2Xm'], name: 'fldtxIZCE5x0aFVdy', adds: true },
	{ where: 'AISF Spring 2027, Acceptance & Logistics', base: SPRING, table: 'tblrMVbtqhsmzoGyK', person: 'fldFE8jT5mtr5QEZ8', emails: ['fldhF6NnJiOhfWaqc'], name: 'fldE6GvAU2vjfcLvO' },
	{ where: 'AISF Spring 2027, Weekly attendance & feedback', base: SPRING, table: 'tblyneO97izqnzIcE', person: 'fldsxuN0nmWa91Qz9', emails: ['fldkiztT0hMbPtnyA'], name: 'fldzs5SWqOObrpPX2' },
	{ where: 'AISF Spring 2027, Facilitator reflections', base: SPRING, table: 'tblSv5mNKjL7NUaUy', person: 'fldg2bBuZzOqDG3Ts', emails: ['fldPtIdMg8wFTze60'], name: 'fldQ45XQykok50XLJ' },
	{ where: 'AISF Spring 2027, Make-ups', base: SPRING, table: 'tblWA4AY4s56Wmis6', person: 'fld05bo4WJWL2i3i7', emails: ['fld2q0Lf3lyTw5Oc0'], name: 'flddFiuPW30mgPRQt' }
];

const keys = () => [...new Set([env.PORTAL_FORMS_TOKEN, env.PORTAL_REVIEW_TOKEN, env.PORTAL_AISF_TOKEN, env.PORTAL_PEOPLE_TOKEN].filter(key => !!key))] as string[];
/** Asks Airtable with each key in turn, since each was made for some of the bases. */
async function ask(url: URL, init: RequestInit = {}) {
	let status = 'no key';
	for (const key of keys()) {
		const response = await fetch(url, { ...init, headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(20000) });
		if (response.ok) return response.json();
		status = String(response.status);
		if (![401, 403, 404].includes(response.status)) break;
	}
	throw new Error(`Airtable refused: ${status}`);
}

async function rowsOf(t: Table): Promise<PersonRow[]> {
	const rows: PersonRow[] = [];
	let offset: string | undefined;
	do {
		const url = new URL(`https://api.airtable.com/v0/${t.base}/${t.table}`);
		url.searchParams.set('returnFieldsByFieldId', 'true');
		for (const field of [t.person, t.name, ...t.emails]) url.searchParams.append('fields[]', field);
		if (offset) url.searchParams.set('offset', offset);
		const page = (await ask(url)) as { records: (FormRow & { createdTime: string })[]; offset?: string };
		rows.push(...page.records.map(({ id, createdTime, fields: f }) => ({ id, created: createdTime, person: String(f[t.person] ?? '').trim(), emails: t.emails.map(field => String(f[field] ?? '')), name: String(f[t.name] ?? '').trim() })));
		offset = page.offset;
	} while (offset);
	return rows;
}

export type PersonRun = { filled: number; added: number; findings: Finding[] };

/** One run. `records` are MAIA People's, with their addresses, MAIA IDs and Merged Into. A table that can't be read or
 * written is reported and the rest still run. */
export async function fillPersonColumns(records: FormRow[]): Promise<PersonRun> {
	const ids = idsByAddress(records);
	const run: PersonRun = { filled: 0, added: 0, findings: [] };
	for (const t of TABLES) {
		try {
			const { fill, add, findings } = planPerson(t, await rowsOf(t), ids);
			run.findings.push(...findings);
			// One after another, so that two people don't get the same ID, and someone in two rows is added once.
			for (const row of add) {
				const email = row.emails[0].trim().toLowerCase();
				if (!ids.has(email)) {
					ids.set(email, (await addPerson(row.name, email)).maiaId);
					run.added++;
				}
				fill.push({ id: row.id, person: ids.get(email)! });
			}
			for (let at = 0; at < fill.length; at += 10) {
				const batch = fill.slice(at, at + 10);
				await ask(new URL(`https://api.airtable.com/v0/${t.base}/${t.table}`), { method: 'PATCH', body: JSON.stringify({ records: batch.map(({ id, person }) => ({ id, fields: { [t.person]: person } })) }) });
				run.filled += batch.length;
			}
		} catch (problem) {
			console.error(`Filling Person in ${t.where} failed`, problem);
			run.findings.push({ what: t.where, detail: 'The portal could not read or fill its Person column.' });
		}
	}
	return run;
}
