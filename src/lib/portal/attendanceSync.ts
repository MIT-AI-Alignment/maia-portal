// Decides whose a weekly form is and where attendance records disagree. The scheduled run (server/portal/attendanceSync.ts)
// reads and writes; nothing here does. A form belongs to whoever has the address on it. A name alone never decides: two
// fellows of Fall 2026 had namesakes in the portal, and their forms were filed under them.
import { TERM, type Person, type WeeklyForm } from './model.ts';

type PastInvolvement = NonNullable<Person['history']>[number];

export type FormRow = { id: string; fields: Record<string, unknown> };
export type Fellow = { id: string; name: string; email: string; cohortId?: string };
/** Something a person has to settle, shown on Admin > Checks. */
export type Finding = { what: string; detail: string };

/** What Person says on a row about someone who isn't MAIA's to count, such as a visitor to one session. */
export const GUEST = 'Guest';

const text = (value: unknown) => String((Array.isArray(value) ? value[0] : value) ?? '').trim();
const plain = (name: string) => name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();

/** Whose form it is. `addresses` leads from every address MAIA knows to a portal id, or to null for someone with no
 * account or an address two people share. The form's Person column, a MAIA ID, comes first (`byMaiaId`), so a form settled
 * there by hand stays settled. An address nobody has is a typo or a new one: then the full name counts, but only if one
 * person in the portal has it and they are in a cohort this term. It need not be the cohort on the form, which for a
 * make-up is the one they visited. */
export function ownerOf(form: { email: string; name: string; person?: string }, addresses: Map<string, string | null>, people: Fellow[], byMaiaId: Map<string, string> = new Map()): { id: string } | { why: string } {
	const settled = byMaiaId.get(form.person ?? '');
	if (settled) return { id: settled };
	const known = addresses.get(form.email.trim().toLowerCase());
	if (known) return { id: known };
	if (known === null) return { why: 'The address belongs to someone with no portal account, or to more than one person.' };
	const named = people.filter(p => plain(p.name) && plain(p.name) === plain(form.name));
	if (named.length === 1 && named[0].cohortId) return { id: named[0].id };
	return { why: named.length > 1 ? 'Nobody has the address on it, and more than one person has the name.' : named.length ? 'Nobody has the address on it. The name fits someone in no cohort this term.' : 'Nobody has the address or the name on it.' };
}

const rating = (value: unknown) => Math.min(7, Math.max(1, Math.round(Number(value) || 1)));

/** What the portal's forms should be, given Airtable's rows. One form per person and session, the last one sent. A form the
 * portal already holds stays with that person unless its address says it is someone else's. */
export function planForms(rows: FormRow[], held: WeeklyForm[], addresses: Map<string, string | null>, people: Fellow[], cohorts: Record<string, string>, byMaiaId: Map<string, string> = new Map()) {
	const latest = new Map<string, { sent: string; form: WeeklyForm }>();
	const unsettled: Finding[] = [];
	const holds = new Map(held.map(form => [form.id, form]));
	for (const { id, fields: f } of rows) {
		const week = Number(text(f.Week).match(/(\d+)/)?.[1]);
		if (!(week >= 1 && week <= TERM.weeks)) continue;
		const cohortId = cohorts[text(f.Cohort)];
		const name = text(f['Fellow name']), person = text(f.Person);
		if (person === GUEST) continue;
		const owner = ownerOf({ email: text(f['Fellow email']), name, person }, addresses, people, byMaiaId);
		const personId = 'id' in owner ? owner.id : holds.get(id)?.personId;
		if ('why' in owner) unsettled.push({ what: `Weekly form from ${name || 'someone unnamed'}, week ${week}`, detail: `${owner.why} ${personId ? `Counted for ${people.find(p => p.id === personId)?.name ?? personId}.` : 'Not counted for anyone.'}` });
		const attended = cohortId ?? people.find(p => p.id === personId)?.cohortId;
		if (!personId || !attended) continue;
		const sent = text(f['Submitted at']);
		const key = `${personId}:${week}`;
		if ((latest.get(key)?.sent ?? '') > sent) continue;
		latest.set(key, { sent, form: {
			id, personId, week, cohortId: attended, session: rating(f['Session enjoyment']), readings: rating(f.Readings), facilitation: rating(f['Discussion quality']),
			takeaway: text(f['Biggest update']), improve: text(f['Curriculum or facilitator feedback']), vibes: text(f['Vibes box']) || undefined, at: sent.slice(0, 10)
		} });
	}
	const forms = [...latest.values()].map(one => one.form);
	const read = new Set(rows.map(row => row.id)), wanted = new Set(forms.map(form => form.id));
	const same = (a: WeeklyForm, b?: WeeklyForm) => !!b && (['personId', 'week', 'cohortId', 'session', 'readings', 'facilitation', 'takeaway', 'improve', 'at'] as const).every(key => a[key] === b[key]) && (a.vibes ?? '') === (b.vibes ?? '');
	return {
		put: forms.filter(form => !same(form, holds.get(form.id))),
		// Now someone else's, or sent again later. A form Airtable no longer has is left alone.
		drop: held.filter(form => read.has(form.id) && !wanted.has(form.id)),
		unsettled
	};
}

export type Counted = { term: string; weeks: number[]; sessions?: number };
const TERMS: Record<string, string> = { Fall: 'FA', Spring: 'SP', Summer: 'SU', Winter: 'IAP' };
const code = (when = '') => when.replace(/^(\w+) 20(\d\d)$/, (all, season, year) => (TERMS[season] ? TERMS[season] + year : all));

/** A person's earlier terms with the sessions MAIA People counts them at. Null when they already agree. */
export function correctedHistory(history: PastInvolvement[], counted: Counted[]): PastInvolvement[] | null {
	let changed = false;
	const next = history.map(line => {
		const said = line.what === 'AISF fellow' ? counted.find(one => one.term === code(line.when)) : undefined;
		if (!said) return line;
		const weeks = said.weeks.length ? said.weeks : line.weeks;
		const sessions = said.weeks.length || said.sessions || line.sessions;
		if (JSON.stringify(weeks) === JSON.stringify(line.weeks) && sessions === line.sessions) return line;
		changed = true;
		return { ...line, ...(weeks ? { weeks } : {}), ...(sessions ? { sessions } : {}) };
	});
	return changed ? next : null;
}

/** "1, 2, 4" as numbers, in order and once each. */
export const weekList = (said: unknown) => [...new Set(String(said ?? '').split(',').map(Number).filter(week => week > 0))].sort((a, b) => a - b);
