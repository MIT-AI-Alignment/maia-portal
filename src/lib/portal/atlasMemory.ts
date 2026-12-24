// What someone has told Atlas about themselves, and where it may be used. It is only ever read for the person who said
// it (server/portal/personal.ts). Others read a reply in a channel, so there Atlas gets only how they like their answers
// and what they said in that same channel. The one exception is what they asked it to let exec know (`shared`).
// What exec say about other people is not kept here: that is execNotes.ts.

export type Note = { id: string; kind: 'fact' | 'preference'; text: string; place: string; until?: string | null; shared?: boolean; away_from?: string | null };
export type Told = { text?: string; kind?: string; until?: string; replaces?: string; share?: boolean; away_from?: string };

export const LONGEST = 300;
export const MOST = 40;

/** Notes that still hold today and may be used where the question was asked. */
export const usable = (notes: Note[], place: string, today: string) =>
	notes.filter(note => (!note.until || note.until >= today) && (place === 'dm' || note.kind === 'preference' || note.place === place));

export const noteLines = (notes: Note[]) => notes.map(note => `${note.id}: ${note.text}${note.until ? ` (until ${note.until})` : ''}${note.shared ? ' (shared with exec)' : ''}`).join('\n');

/** What people have asked Atlas to let exec know, and that still holds, under their names. */
export const sharedLines = (notes: (Note & { name: string })[], today: string) =>
	notes.filter(note => note.shared && note.kind === 'fact' && (!note.until || note.until >= today)).map(note => `${note.name}: ${note.text}${note.until ? ` (until ${note.until})` : ''}`).join('\n');

/** A note ready to keep, or what to tell Claude when it can't be. */
export function toKeep(told: Told, place: string, today: string): Omit<Note, 'id'> | string {
	const text = (told.text ?? '').replace(/\s+/g, ' ').trim();
	if (!text) return 'Nothing is saved: there was nothing to keep.';
	if (text.length > LONGEST) return `Nothing is saved: keep it under ${LONGEST} characters.`;
	const until = told.until?.trim() || undefined;
	if (until && (!/^\d{4}-\d\d-\d\d$/.test(until) || Number.isNaN(Date.parse(until)))) return 'Nothing is saved: give until as YYYY-MM-DD.';
	if (until && until < today) return 'Nothing is saved: that date has passed. Check which date they mean.';
	const from = told.away_from?.trim() || undefined;
	if (from && (!/^\d{4}-\d\d-\d\d$/.test(from) || Number.isNaN(Date.parse(from)) || !until || from > until)) return 'Nothing is saved: give away_from as YYYY-MM-DD, no later than until.';
	const kind = told.kind === 'preference' ? 'preference' : 'fact';
	const shared = told.share === true && kind === 'fact';
	return { text, kind, place, until, shared, ...(shared && from ? { away_from: from } : {}) };
}
