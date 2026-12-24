// Attendance marked in the portal (the Check in dialog, or the marks on AISF Attendance) is written to the
// Fall '26 AISF base's Attendance register, which is the source of truth for attendance; the import reads it
// back (scripts/portal-import.mjs). One row per fellow and week, keyed "<application record>:<week>".
//   PORTAL_AISF_TOKEN  a personal access token that can read and write records in that base
// Without it nothing is sent, and the portal keeps its marks (and check-in times) itself.
import { env } from '$env/dynamic/private';
import type { Database, RegisterEntry } from '$lib/portal/model';
import { isExample } from '$lib/portal/model';
import { movement } from '$lib/portal/aisf';

const BASE = 'https://api.airtable.com/v0/appl0nOt45L6eUfMu';
const APPLICATIONS = `${BASE}/tblhwLHJncGrppko3`;
const REGISTER = `${BASE}/tblU5EzfNa6tZVyzR`;
// Field ids, so a renamed column keeps working.
const F = {
	key: 'fldBSYNlidPdRESMc', fellow: 'fldNz5L0GD5KxHx8i', week: 'flduNLPqyQg54BwZr', cohort: 'fldKyMfyA3hT2COTD',
	status: 'fldQGKSDHDZD6eOwj', by: 'fldDFgu9xam2Tr06l', at: 'fldsgL6OSRvVpFJJ6'
};
/** Added once David agrees; written when the base has it. */
const CHECKED_IN = 'Checked in at';
// The cohort codes the portal uses, and their Airtable records (as in scripts/portal-import.mjs).
export const COHORTS: Record<string, string> = {
	U01: 'recK0JIk420SYYj9H', U02: 'recArNbDRduQg4uIR', U03: 'recOvAazfPHGwPL1J', U04: 'recUGAFMpUpm9UCqN',
	U05: 'recB8xBXO7fHFX1Nk', U06: 'recHpqiz4w75svBOi', U07: 'rectscLwRNghqbBCg', U08: 'reccWieF9ecVkqlWy',
	U09: 'recNUGNz1SiK70mu9', U10: 'recSmmyP0AdgIjJjN', U11: 'recFiCo03jlJbnGWD',
	G01: 'recVMamHxOmsmEB9c', G02: 'recuIC2jJNT14N2i0', G03: 'recm5H3XQUGjoaajc'
};
const STATUS: Record<RegisterEntry['status'], string> = { present: 'Attended own session', makeup: 'Made up', absent: 'Absent', excused: 'Excused' };

const headers = () => ({ Authorization: `Bearer ${env.PORTAL_AISF_TOKEN}`, 'Content-Type': 'application/json' });
const quote = (value: string) => `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

async function applicationFor(email: string): Promise<string | null> {
	const url = new URL(APPLICATIONS);
	url.searchParams.set('filterByFormula', `LOWER({Email}) = ${quote(email.toLowerCase())}`);
	url.searchParams.append('fields[]', 'Email');
	const response = await fetch(url, { headers: headers(), signal: AbortSignal.timeout(15000) });
	if (!response.ok) throw new Error(`Airtable responded ${response.status}`);
	const { records } = (await response.json()) as { records: { id: string }[] };
	return records.length === 1 ? records[0].id : null;
}

/** Writes one fellow's attendance for one week, as the portal now has it, to the Attendance register. */
export async function pushAttendance(d: Database, personId: string, week: number, byName: string): Promise<void> {
	if (!env.PORTAL_AISF_TOKEN || isExample(personId)) return;
	try {
		const person = d.people.find(p => p.id === personId);
		if (!person) return;
		const application = await applicationFor(person.email);
		if (!application) {
			console.error(`Attendance not written to Airtable: no single AISF application for ${person.id}`);
			return;
		}
		const entry = d.register.find(r => r.personId === personId && r.week === week);
		const cohortId = entry?.status === 'makeup'
			? person.cohortId && movement(d, person.cohortId, week).elsewhere.find(s => s.personId === personId)?.to
			: entry ? person.cohortId : undefined;
		const fields: Record<string, unknown> = {
			[F.key]: `${application}:${week}`, [F.fellow]: [application], [F.week]: week,
			[F.status]: entry ? STATUS[entry.status] : 'Not recorded',
			[F.cohort]: cohortId && COHORTS[cohortId] ? [COHORTS[cohortId]] : [],
			[F.by]: `${byName} (via portal${entry?.at ? ' check-in' : ''})`, [F.at]: new Date().toISOString()
		};
		const send = (withTime: boolean) => fetch(REGISTER, {
			method: 'PATCH', headers: headers(), signal: AbortSignal.timeout(15000),
			body: JSON.stringify({ performUpsert: { fieldsToMergeOn: [F.key] }, records: [{ fields: withTime ? { ...fields, [CHECKED_IN]: entry?.at ?? null } : fields }] })
		});
		let response = await send(true);
		// Until the base has a "Checked in at" field, the rest is written without it.
		if (response.status === 422) response = await send(false);
		if (!response.ok) throw new Error(`Airtable responded ${response.status}`);
	} catch (problem) {
		console.error('Writing attendance to Airtable failed', problem);
	}
}
