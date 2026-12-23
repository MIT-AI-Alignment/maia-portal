// What the portal pages read and call. The rules for every change live in
// actions.ts; this file applies them to the copy of the data held in the browser
// and, when the site has a portal database, sends each change to the server.
//
// Without a database (PORTAL_DATABASE_URL unset) the portal is a demo: example
// data kept in this browser's localStorage, with nothing verified.
import { karma } from './karma';
import { derived, get, writable } from 'svelte/store';
import { browser } from '$app/environment';
import { demo } from './demo';
import { NO_TEXTS, joinApplications, joinMembership, type Parts, type Tags, type Texts } from './parts';
import { ACTIONS, ids, isMitEmail, type ActionName, type Ctx } from './actions';
import type {
	PollAudience,
	Annotation, CardStatus, Cell, ChartSpec, ColumnType, Contact, Database, Decision, FeatureId, PairingKind, Person, Project, ProjectFacts, RegisterStatus, Role,
	ReactionKey, Stance, WeeklyForm, ContextAxis, ExecAxis,
	Standing, PageKind
} from './model';

export { canMeet, canSee, cohortSessions, cohortSize, isMitEmail, pairingPool } from './actions';

// Raised when the example data gains records an older copy in the browser would hide (v4: feedback).
const DB_KEY = 'maia-portal:db:v4';
if (browser) try { localStorage.removeItem('maia-portal:db:v3'); } catch { /* storage refused */ }
const SESSION_KEY = 'maia-portal:session';
const API = '/portal/api';

function read<T>(key: string): T | undefined {
	if (!browser) return;
	try {
		const raw = localStorage.getItem(key);
		return raw ? (JSON.parse(raw) as T) : undefined;
	} catch {
		return; // Unreadable storage falls back to the example data.
	}
}

function write(key: string, value: unknown) {
	// Real member data never goes into browser storage.
	if (!browser || get(live)) return;
	try {
		if (value === null) localStorage.removeItem(key);
		else localStorage.setItem(key, JSON.stringify(value));
	} catch {
		// Private windows may refuse storage; the session then lasts until reload.
	}
}

/** True when the data comes from the portal database rather than the demo. */
export const live = writable(false);
/** Set when the server refuses or cannot save a change. */
export const syncError = writable('');
export const db = writable<Database>(demo(read<Database>(DB_KEY)));
export const sessionId = writable<string | null>(read<string>(SESSION_KEY) ?? null);
db.subscribe(value => write(DB_KEY, value));
sessionId.subscribe(value => write(SESSION_KEY, value));

export const me = derived([db, sessionId], ([$db, $id]) => $db.people.find(p => p.id === $id));
export const peopleById = derived(db, $db => new Map($db.people.map(p => [p.id, p])));
/** Photo by name, looked up once for everyone and not once for every face on a page. */
export const photoByName = derived(db, $db => new Map($db.people.filter(p => p.photo).map(p => [p.name, p.photo!])));
/** Each person's karma: the votes on what they have written in the forum. */
export const karmaOf = derived(db, $db => karma($db));

// The version of each part of the data this tab holds, by the server's tags (parts.ts). A part changed here
// loses its tag until the server has sent its own copy of it.
let tags: Tags = {};
let texts: Texts = NO_TEXTS;
/** True from when a page opens until the long answers of the applications have come. */
export const filling = writable(false);

/** The layout calls this with what the server sent for the signed-in person. */
export function connect(server: { state: Database; tags: Tags; meId: string | null }) {
	live.set(true);
	tags = server.tags;
	texts = NO_TEXTS;
	db.set(server.state);
	sessionId.set(server.meId);
	// The page opens without the long answers, so that it opens fast; they are asked for straight after.
	filling.set(!!server.meId && !tags.texts);
	if (get(filling)) void refresh();
}

/** Takes in the parts the server sent. The others stay as they are. */
function take(body: { parts: Partial<Parts>; tags: Tags }) {
	const { texts: newTexts, ...parts } = body.parts;
	if (newTexts) texts = newTexts;
	tags = { ...tags, ...body.tags };
	if (Object.keys(body.parts).length) {
		const next: Database = { ...get(db), ...parts };
		if (newTexts || parts.applications) next.applications = joinApplications(next.applications, texts);
		if (newTexts || parts.membership) next.membership = joinMembership(next.membership, texts);
		db.set(next);
	}
	if (tags.texts) filling.set(false);
}

export function resetDemo() {
	if (!get(live)) db.set(demo());
}

// --- Saving --------------------------------------------------------------------

// Changes are sent one at a time, in order. While some are waiting, the browser
// keeps its own result; once the last one is saved the server's copy replaces it.
let queue: Promise<unknown> = Promise.resolve();
let waiting = 0;
// Counts the changes made in this tab. A reload that was asked for before a change is out of date
// by the time it comes back, so it is dropped rather than briefly undoing the change on screen.
let changes = 0;
function send(name: ActionName, args: unknown[], nonce: string) {
	waiting += 1;
	queue = queue
		.then(() => fetch(`${API}/act`, {
			method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, args, nonce, tags })
		}))
		.then(async response => {
			if (!response.ok) throw new Error((await response.json().catch(() => null))?.message ?? 'Could not save');
			return response.json() as Promise<{ parts: Partial<Parts>; tags: Tags }>;
		})
		.then(body => {
			waiting -= 1;
			// The page already shows the change; the server's copy replaces it once nothing else is waiting.
			if (!waiting) take(body);
		})
		.catch(async (cause: Error) => {
			waiting -= 1;
			syncError.set(`${cause.message}. Your last change was not saved.`);
			if (!waiting) await refresh();
		});
}

let asking: Promise<void> | null = null;

/** Asks the server for the parts that other people changed. The regular check is `idle`: it sits out while an earlier one is still on its way. */
export async function refresh(idle = false): Promise<void> {
	while (asking) {
		if (idle) return;
		await asking;
	}
	if (!get(live) || waiting || !get(sessionId)) return;
	asking = ask().finally(() => (asking = null));
	return asking;
}

async function ask() {
	const asked = changes;
	try {
		// A connection that stalls is given up after a minute, and the next check starts afresh.
		const response = await fetch(`${API}/state`, { headers: { 'x-portal-tags': JSON.stringify(tags) }, signal: AbortSignal.timeout(60_000) });
		if (response.status === 401) return location.assign('/portal/login/');
		// 204: the same as what this tab already has.
		if (!response.ok || response.status === 204) return;
		const body = await response.json();
		if (!waiting && asked === changes) take(body);
	} catch {
		// Offline or stalled: tried again at the next check.
	}
}

type Args<K extends ActionName> = (typeof ACTIONS)[K] extends (ctx: Ctx, ...args: infer A) => unknown ? A : never;

function run<K extends ActionName>(name: K, ...args: Args<K>): { error?: string; ids: string[] } {
	const person = get(me);
	if (!person) throw new Error('Not signed in');
	const nonce = Array.from(crypto.getRandomValues(new Uint8Array(8)), n => (n % 36).toString(36)).join('');
	const made: string[] = [];
	const action = ACTIONS[name] as (ctx: Ctx, ...args: unknown[]) => Database | string | void;
	const out = action({ d: get(db), me: person, uid: ids(nonce, made), now: () => new Date().toISOString() }, ...args);
	if (typeof out === 'string') return { error: out, ids: [] };
	if (!out) return { ids: [] };
	const before = get(db);
	for (const part of Object.keys(out) as (keyof Database)[]) if (out[part] !== before[part]) delete tags[part];
	db.set(out);
	changes += 1;
	if (get(live)) send(name, args, nonce);
	return { ids: made };
}

// --- Sign-in -------------------------------------------------------------------

/**
 * Demo sign-in: nothing is verified, and a new address picks a role to preview.
 * With a database, people sign in through /portal/auth instead (see the login page).
 */
export function signIn(email: string, name?: string, role: Role = 'member'): Person {
	const address = email.trim().toLowerCase();
	if (!isMitEmail(address)) throw new Error('Use your @mit.edu address.');
	let person = get(db).people.find(p => p.email === address);
	if (!person) {
		const id = address.split('@')[0];
		person = {
			id, email: address, role, year: '', course: '',
			name: name?.trim() || id, joined: new Date().toISOString().slice(0, 10)
		};
		db.update(d => ({ ...d, people: [...d.people, person!] }));
	}
	sessionId.set(person.id);
	return person;
}

export async function signOut() {
	if (get(live)) {
		await fetch('/portal/auth/signout', { method: 'POST' }).catch(() => undefined);
		// A full load, so nothing of the signed-in person's data stays in memory.
		location.assign('/portal/login/');
	} else sessionId.set(null);
}

// --- Changes -------------------------------------------------------------------

/** Returns a message when the change is refused. */
export const setRole = (personId: string, role: Role) => run('setRole', personId, role).error;
export const setStanding = (personId: string, to: Standing) => void run('setStanding', personId, to);
export const setTitles = (personId: string, titles: string[]) => void run('setTitles', personId, titles);
export const setProjectContact = (id: string, personId: string) => void run('setProjectContact', id, personId);
export const setProjectFacts = (id: string, facts: ProjectFacts) => run('setProjectFacts', id, facts).error;
export const requestCard = () => void run('requestCard');
export const setCard = (personId: string, card: CardStatus) => void run('setCard', personId, card);
export const updateProfile = (patch: Pick<Person, 'name' | 'year' | 'course'> & { gradYear?: number | null; interests?: string[]; phone?: string; channelsOff?: Contact[]; bio?: string; dietary?: string; contactEmail?: string; inviteEmail?: string }) => void run('updateProfile', patch);

export const toggleRsvp = (eventId: string) => void run('toggleRsvp', eventId);
export const saveEvent = (draft: Parameters<typeof ACTIONS.saveEvent>[1]) => run('saveEvent', draft);
export const removeEvent = (eventId: string) => void run('removeEvent', eventId);
export const registerSection = (eventId: string, sectionId: string | null) => void run('registerSection', eventId, sectionId);
export const toggleCheckin = (eventId: string, personId: string) => void run('toggleCheckin', eventId, personId);
export const checkIn = (eventId: string, personId: string) => void run('checkIn', eventId, personId);
export const markEvent = (eventId: string, personId: string, status: 'present' | 'absent' | null) => void run('markEvent', eventId, personId, status);

export const addComment = (postId: string, body: string, extra: { parentId?: string; quote?: string } = {}) =>
	void run('addComment', postId, body, extra);
export const vote = (commentId: string, value: 1 | -1) => void run('vote', commentId, value);
export const react = (commentId: string, key: ReactionKey) => void run('react', commentId, key);
export const addAnnotation = (annotation: Pick<Annotation, 'postId' | 'para' | 'start' | 'end' | 'reaction' | 'note'>) =>
	void run('addAnnotation', annotation);
export const removeAnnotation = (id: string) => void run('removeAnnotation', id);
/** Returns the new post's id. */
export const addPost = (title: string, text: string, url?: string, published?: string): string | undefined => run('addPost', title, text, url, published).ids[0];
export const editPost = (postId: string, title: string, text: string, url?: string, published?: string) => void run('editPost', postId, title, text, url, published);

export const placeForecast = (questionId: string, p: number, low?: number, high?: number) => run('placeForecast', questionId, p, low, high).error;
/** Returns a message when the question is refused. */
export const askQuestion = (question: { title: string; detail: string; closes: string; topic: 'AI' | 'MAIA' }) => run('askQuestion', question).error;
export const removeQuestion = (questionId: string) => void run('removeQuestion', questionId);
/** Returns a message when the poll is refused. */
export const askPoll = (poll: { title: string; detail?: string; options: string[]; audience: PollAudience; closes?: string }) => run('askPoll', poll).error;
export const thank = (toId: string, words: string) => run('thank', toId, words).error;
export const votePoll = (pollId: string, option: number) => void run('votePoll', pollId, option);
export const closePoll = (pollId: string) => void run('closePoll', pollId);
export const removePoll = (pollId: string) => void run('removePoll', pollId);
export const resolveQuestion = (questionId: string, result: boolean | number | null) => void run('resolveQuestion', questionId, result);

export const submitWeeklyForm = (form: Omit<WeeklyForm, 'id' | 'personId' | 'at'>) => void run('submitWeeklyForm', form);
export const setRegister = (personId: string, week: number, status: RegisterStatus | null, checkedIn = false) =>
	void run('setRegister', personId, week, status, checkedIn);
export const requestMakeup = (request: { week: number; to: string }) => void run('requestMakeup', request);
export const cancelMakeup = (week: number) => void run('cancelMakeup', week);
/** Returns a message when the change is refused. */
export const reviewSwitch = (id: string, approve: boolean) => run('reviewSwitch', id, approve).error;
export const setDecision = (applicationId: string, decision: Decision | undefined) => void run('setDecision', applicationId, decision);
export const applyForMembership = (why: string) => void run('applyForMembership', why);
export const weighIn = (id: string, stance: Stance | '', note?: string, scores?: Partial<Record<ExecAxis, number>>) => void run('weighIn', id, stance, note, scores);
export const decideMembership = (id: string, decision: string | null) => void run('decideMembership', id, decision);
export const stageMembership = (id: string, stage: string) => void run('stageMembership', id, stage);
export const rankFellows = (axis: ContextAxis, standings: Record<string, number>) => run('rankFellows', axis, standings).error;
export const giveContext = (id: string, note?: string) => void run('giveContext', id, note);
export const rateApplication = (applicationId: string, stance: string) => void run('rateApplication', applicationId, stance);
export const toggleStandout = (personId: string, week: number) => void run('toggleStandout', personId, week);
export const answerSession = (cohortId: string, week: number, value: 'yes' | 'no' | null) => void run('answerSession', cohortId, week, value);
export const requestCover = (cohortId: string, week: number, on: boolean) => void run('requestCover', cohortId, week, on);
export const coverSession = (cohortId: string, week: number, cover: boolean) => void run('coverSession', cohortId, week, cover);
export const noteStandout = (personId: string, week: number, note: string) => void run('noteStandout', personId, week, note);
export const setBigLittle = (wants: { wantsBig?: boolean; canBig?: boolean }) => void run('setBigLittle', wants);
/** Returns a message when the change is refused. */
export const assignBig = (littleId: string, bigId: string | null) => run('assignBig', littleId, bigId).error;
/** Returns a message when the change is refused. */
export const matchBigs = () => run('matchBigs').error;
export const setAvailability = (mine: { free?: string[]; dinners?: boolean }) => void run('setAvailability', mine);
export const setPairUp = (on: boolean) => void run('setPairUp', on);
export const reviewMembership = (id: string, approve: boolean) => void run('reviewMembership', id, approve);

export const proposeProject = (draft: { name: string; summary: string }) => run('proposeProject', draft).ids[0];
export const reviewProject = (id: string, approve: boolean) => void run('reviewProject', id, approve);
export const updateProject = (id: string, patch: Partial<Pick<Project, 'name' | 'summary' | 'status' | 'icon'>>) => void run('updateProject', id, patch);
export const setProjectActive = (id: string, active: boolean) => void run('setProjectActive', id, active);
export const addPage = (id: string, page: { title: string; kind: PageKind; leadsOnly?: boolean }) => void run('addPage', id, page);
export const updatePage = (id: string, pageId: string, patch: { title?: string; body?: string; open?: boolean; leadsOnly?: boolean; chart?: ChartSpec }) => void run('updatePage', id, pageId, patch);
export const removePage = (id: string, pageId: string) => void run('removePage', id, pageId);
/** Returns a message when the change is refused. */
export const addColumn = (id: string, pageId: string, column: { name: string; type: ColumnType; options?: string[]; required?: boolean }) => run('addColumn', id, pageId, column).error;
export const updateColumn = (id: string, pageId: string, columnId: string, patch: { name?: string; options?: string[]; required?: boolean; move?: -1 | 1 }) => void run('updateColumn', id, pageId, columnId, patch);
export const removeColumn = (id: string, pageId: string, columnId: string) => void run('removeColumn', id, pageId, columnId);
export const addRow = (id: string, pageId: string) => void run('addRow', id, pageId);
export const setCell = (id: string, pageId: string, rowId: string, columnId: string, value: Cell | null) => void run('setCell', id, pageId, rowId, columnId, value);
export const removeRow = (id: string, pageId: string, rowId: string) => void run('removeRow', id, pageId, rowId);
/** Returns a message when the answer is refused. */
export const submitForm = (id: string, pageId: string, answers: Record<string, Cell>) => run('submitForm', id, pageId, answers).error;
export const askToJoin = (id: string, inactive = false) => void run('askToJoin', id, inactive);
export const reviewJoin = (id: string, personId: string, accept: boolean) => void run('reviewJoin', id, personId, accept);
/** Returns a message when the change is refused. */
export const setProjectRole = (id: string, personId: string, role: 'lead' | 'contributor' | null) => run('setProjectRole', id, personId, role).error;
export const setProjectParts = (id: string, personId: string, held: string[]) => void run('setProjectParts', id, personId, held);
/** Returns a message when the change is refused. */
export const setPartChannel = (id: string, partId: string, channel: { name: string; link: string; drive?: string }) => run('setPartChannel', id, partId, channel).error;
/** Returns a message when the change is refused. */
export const leaveProject = (id: string) => run('leaveProject', id).error;
export const logUpdate = (id: string, entry: { date: string; hours: number; text: string }) => void run('logUpdate', id, entry);
export const editLogEntry = (id: string, entryId: string, entry: { date: string; hours: number; text: string }) => void run('editLogEntry', id, entryId, entry);
export const removeLogEntry = (id: string, entryId: string) => void run('removeLogEntry', id, entryId);
/** Returns a message when the change is refused. */
export const heart = (on: string) => run('heart', on);
export const heartPulse = (id: string, due: string) => run('heartPulse', id, due);
export const savePulse = (id: string, due: string, words: string, was: string) => run('savePulse', id, due, words, was).error;
/** Returns a message when it is refused. */
export const postUpdate = (id: string, words: string, part?: string) => run('postUpdate', id, words, part).error;
export const editUpdate = (id: string, updateId: string, words: string) => run('editUpdate', id, updateId, words).error;
export const removeUpdate = (id: string, updateId: string) => run('removeUpdate', id, updateId);
export const leaveFeedback = (about: Parameters<typeof ACTIONS.leaveFeedback>[1], words: string, named: boolean) => run('leaveFeedback', about, words, named).error;
/** Returns a message when the change is refused. */
export const setFeature = (id: FeatureId, on: boolean) => run('setFeature', id, on).error;
export const removeFeedback = (id: string) => void run('removeFeedback', id);
export const dismissNotice = (key: string) => void run('dismissNotice', key);
export const undoNotice = (key: string) => void run('undoNotice', key);
export const checkNotice = (key: string) => void run('checkNotice', key);

export const bookMeeting = (withId: string, at: string, place: string, note: string) => void run('bookMeeting', withId, at, place, note);
export const proposeTime = (id: string, at: string, place: string) => void run('proposeTime', id, at, place);
export const respondMeeting = (id: string, accept: boolean) => void run('respondMeeting', id, accept);
export const runPairing = (kind: PairingKind) => void run('runPairing', kind);
