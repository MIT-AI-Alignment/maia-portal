// Nobody's role on the portal changes until David signs it off (David, 24 December 2026): not when a term starts or ends,
// not when a script runs, and not because MAIA People has a new row. A script that finds a difference lists it as waiting,
// and writes it only for the people named after --approve. An exec changing one person in Community > Edit roles is a sign-off in itself.

/** What says or shows someone's role: the role, since when, the terms on their profile, and whether they are active or an alum. */
export const ROLE_FIELDS = ['role', 'roleSince', 'since', 'terms', 'active', 'alum'] as const;

/** The portal ids named after --approve: "--approve ann,ben" or "--approve ann --approve ben". There is no way to say everyone. */
export function approvedIn(argv: string[]): Set<string> {
	const named = argv.flatMap((arg, i) => (arg === '--approve' ? (argv[i + 1] ?? '').split(',') : arg.startsWith('--approve=') ? arg.slice('--approve='.length).split(',') : []));
	const ids = named.map(id => id.trim().toLowerCase()).filter(id => id && !id.startsWith('--'));
	if (ids.includes('all') || ids.includes('*')) throw new Error('Name each person after --approve. Roles are signed off one by one.');
	return new Set(ids);
}

/** A person's changes, split into what can be written now and what waits for a sign-off. */
export function splitForSignOff(id: string, diff: Record<string, unknown>, approved: Set<string>): { write: Record<string, unknown>; waiting: Record<string, unknown> } {
	const waits = (key: string) => (ROLE_FIELDS as readonly string[]).includes(key) && !approved.has(id.toLowerCase());
	const entries = Object.entries(diff);
	return { write: Object.fromEntries(entries.filter(([key]) => !waits(key))), waiting: Object.fromEntries(entries.filter(([key]) => waits(key))) };
}
