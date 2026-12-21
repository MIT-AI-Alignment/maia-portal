// Which term of MAIA People's Involvement table a role that starts on a date belongs to. January goes with
// spring, since IAP is not a term anyone holds a role in; June to August is summer; September on is fall.

/** "2026-12-21" as { term: 'FA26', start: '2026-09-01', year: '2026–27' }, the way Involvement rows are written. */
export function involvementTerm(date: string): { term: string; start: string; year: string } {
	const year = Number(date.slice(0, 4));
	const month = Number(date.slice(5, 7));
	const [season, from] = month <= 5 ? ['SP', '02'] : month <= 8 ? ['SU', '06'] : ['FA', '09'];
	const first = season === 'FA' ? year : year - 1;
	return { term: `${season}${String(year).slice(-2)}`, start: `${year}-${from}-01`, year: `${first}–${String(first + 1).slice(-2)}` };
}

/** "FA26" as "FA'26". */
export const termLabel = (term: string) => term.replace(/^([A-Z]+)(\d\d)$/, "$1'$2");

/** One row exec added in the portal, as the Admin page lists them. */
export type AddedRow = { id: string; personId?: string; name: string; role: string; term: string; started: string; byId?: string; by: string };
