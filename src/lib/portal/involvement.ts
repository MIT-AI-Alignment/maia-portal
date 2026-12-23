// Which term of MAIA People's Involvement table a role that starts on a date belongs to. January goes with
// spring, since IAP is not a term anyone holds a role in; June to August is summer; September on is fall.

const SEASON: Record<string, string> = { FA: 'Fall', SP: 'Spring', SU: 'Summer', IAP: 'Winter' };
/** "FA26" as "Fall 2026", the way the portal keeps terms; IAP counts as Winter. Empty for anything else. */
export function termName(term: unknown): string {
	const [, season, year] = String(term ?? '').match(/^(FA|SP|SU|IAP)(\d\d)$/) ?? [];
	return season ? `${SEASON[season]} 20${year}` : '';
}

type Held = Partial<Record<'member' | 'organizer' | 'exec', string[]>>;

/** Exec, organizer and member rule each other out: in a term someone held more than one, only the highest counts. */
export function oneRoleATerm(terms: Held): Held {
	const taken = new Set<string>();
	const out: Held = {};
	for (const role of ['exec', 'organizer', 'member'] as const) {
		const own = [...new Set(terms[role] ?? [])].filter(term => !taken.has(term));
		for (const term of own) taken.add(term);
		if (own.length) out[role] = own;
	}
	return out;
}

/** Someone's terms once they are given a role in one: that term is taken off the other roles. A fellow holds none of the three. */
export function withRole(terms: Held | undefined, role: string, term: string): Held | undefined {
	const out: Held = {};
	for (const each of ['exec', 'organizer', 'member'] as const) {
		const rest = (terms?.[each] ?? []).filter(item => item !== term);
		if (each === role) out[each] = [term, ...rest];
		else if (rest.length) out[each] = rest;
	}
	return Object.keys(out).length ? out : undefined;
}

/** "2026-12-21" as { term: 'FA26', start: '2026-09-01', year: '2026–27' }, the way Involvement rows are written. */
export function involvementTerm(date: string): { term: string; start: string; year: string } {
	const year = Number(date.slice(0, 4));
	const month = Number(date.slice(5, 7));
	const [season, from] = month <= 5 ? ['SP', '02'] : month <= 8 ? ['SU', '06'] : ['FA', '09'];
	const first = season === 'FA' ? year : year - 1;
	return { term: `${season}${String(year).slice(-2)}`, start: `${year}-${from}-01`, year: `${first}–${String(first + 1).slice(-2)}` };
}
