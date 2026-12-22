// What someone has told Atlas about themselves, and where it may be used. It is only ever read for the person who said
// it (server/portal/personal.ts). Others read a reply in a channel, so there Atlas gets only how they like their answers
// and what they said in that same channel. What exec say about other people is not kept here: that is execNotes.ts.

export type Note = { id: string; kind: 'fact' | 'preference'; text: string; place: string; until?: string | null };
export type Told = { text?: string; kind?: string; until?: string; replaces?: string };

export const LONGEST = 300;
export const MOST = 40;

/** Notes that still hold today and may be used where the question was asked. */
export const usable = (notes: Note[], place: string, today: string) =>
	notes.filter(note => (!note.until || note.until >= today) && (place === 'dm' || note.kind === 'preference' || note.place === place));

export const noteLines = (notes: Note[]) => notes.map(note => `${note.id}: ${note.text}${note.until ? ` (until ${note.until})` : ''}`).join('\n');

/** A note ready to keep, or what to tell Claude when it can't be. */
export function toKeep(told: Told, place: string, today: string): Omit<Note, 'id'> | string {
	const text = (told.text ?? '').replace(/\s+/g, ' ').trim();
	if (!text) return 'Nothing is saved: there was nothing to keep.';
	if (text.length > LONGEST) return `Nothing is saved: keep it under ${LONGEST} characters.`;
	const until = told.until?.trim() || undefined;
	if (until && (!/^\d{4}-\d\d-\d\d$/.test(until) || Number.isNaN(Date.parse(until)))) return 'Nothing is saved: give until as YYYY-MM-DD.';
	if (until && until < today) return 'Nothing is saved: that date has passed. Check which date they mean.';
	return { text, kind: told.kind === 'preference' ? 'preference' : 'fact', place, until };
}
