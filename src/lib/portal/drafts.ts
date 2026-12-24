// What someone is writing and has not sent, kept in their own browser, so that leaving the page, closing the box or the
// portal being updated loses nothing. Every box people write in uses it: `keptDraft` gives back what was left there when the
// box opens, `keepDraft` holds it on every change, and null (sent, or Cancel) forgets it.
// It is never sent anywhere. `tab: true` keeps it for this tab only, until it is closed: for words about an applicant,
// feedback that may be anonymous, contact details and anything written while signed out.
// `was` is for changing something that is already saved: what it said when the change began. If it says something else by
// now, the kept change is left alone, so that it never undoes what someone else has saved since.

type Options = { was?: unknown; tab?: boolean };

const PREFIX = 'maia-portal:draft:';
const KEPT_FOR = 30 * 864e5;
let who = 'guest';
// What this tab last read or kept under each key. A page that merely draws again changes nothing, so an empty box in one
// tab never clears what is being written in another.
const seen = new Map<string, string | null>();

const stores = (): Storage[] => {
	try {
		return [localStorage, sessionStorage];
	} catch {
		return []; // Storage refused: nothing is kept, as before.
	}
};
const nameOf = (key: string) => `${PREFIX}${who}:${key}`;
/** Short enough to keep beside the draft in place of the whole text. */
function hash(value: unknown): string {
	const text = JSON.stringify(value) ?? '';
	let sum = 5381;
	for (let i = 0; i < text.length; i += 1) sum = ((sum * 33) ^ text.charCodeAt(i)) >>> 0;
	return `${text.length}.${sum.toString(36)}`;
}
const isPlain = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const print = (value: unknown, was: unknown) => (value === null || value === undefined ? null : JSON.stringify({ was: hash(was), value }));

function read(name: string): { at: number; was: string; value: unknown } | undefined {
	for (const store of stores()) {
		try {
			const kept = JSON.parse(store.getItem(name) ?? 'null');
			if (kept && Date.now() - kept.at < KEPT_FOR) return kept;
		} catch {
			// Unreadable: as if it were not there.
		}
	}
}

/** What was left in a box, or `start` when nothing was. */
export function keptDraft<T>(key: string, start: T, { was }: Options = {}): T {
	const name = nameOf(key);
	const kept = read(name);
	const usable = !!kept && kept.was === hash(was) && (start === null || start === undefined || (typeof kept.value === typeof start && Array.isArray(kept.value) === Array.isArray(start)));
	seen.set(name, usable ? print(kept.value, was) : null);
	if (!usable) return start;
	// A field added to the box since is there too.
	return (isPlain(start) && isPlain(kept.value) ? { ...start, ...kept.value } : kept.value) as T;
}

/** Keeps what is in a box. Null forgets it. */
export function keepDraft(key: string, value: unknown, { was, tab = false }: Options = {}) {
	const name = nameOf(key);
	const next = print(value, was);
	if ((seen.get(name) ?? null) === next) return;
	seen.set(name, next);
	const [local, session] = stores();
	if (!local) return;
	try {
		if (next === null) for (const store of [local, session]) store.removeItem(name);
		else (tab || who === 'guest' ? session : local).setItem(name, JSON.stringify({ at: Date.now(), was: hash(was), value }));
	} catch {
		// Full or refused: it stays on the page only.
	}
}

const names = (store: Storage) => Array.from({ length: store.length }, (_, i) => store.key(i) ?? '');
/** Whose drafts these are, from the signed-in person (store.ts). Old ones go. */
export function draftsOf(personId: string | null) {
	who = personId ?? 'guest';
	for (const store of stores()) for (const name of names(store)) if (name.startsWith(PREFIX) && !read(name)) store.removeItem(name);
}
/** Whether this person has anything unsent here. */
export const hasDrafts = () => stores().some(store => names(store).some(name => name.startsWith(nameOf(''))));
/** Forgets everything this person has unsent here, when they sign out. */
export function dropDrafts() {
	for (const store of stores()) for (const name of names(store)) if (name.startsWith(nameOf(''))) store.removeItem(name);
	seen.clear();
}
