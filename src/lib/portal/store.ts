// Prototype persistence: the whole portal database lives in this browser's
// localStorage. Every mutation goes through a function here so a real API can
// replace the bodies later without touching the pages.
import { derived, get, writable } from 'svelte/store';
import { browser } from '$app/environment';
import { seed } from './seed';
import { ROLES, can } from './model';
import { pairFellows, pairUp } from './pairing';
import type {
	Annotation, Audience, CardStatus, Comment, Database, Decision, Job, Meeting, PairingKind, Person,
	PortalEvent, Post, ReactionKey, RegisterStatus, Role, WeeklyForm
} from './model';

const DB_KEY = 'maia-portal:db:v2';
const SESSION_KEY = 'maia-portal:session';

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
	if (!browser) return;
	try {
		if (value === null) localStorage.removeItem(key);
		else localStorage.setItem(key, JSON.stringify(value));
	} catch {
		// Private windows may refuse storage; the session then lasts until reload.
	}
}

export const db = writable<Database>(read<Database>(DB_KEY) ?? seed());
export const sessionId = writable<string | null>(read<string>(SESSION_KEY) ?? null);
db.subscribe(value => write(DB_KEY, value));
sessionId.subscribe(value => write(SESSION_KEY, value));

export const me = derived([db, sessionId], ([$db, $id]) => $db.people.find(p => p.id === $id));
export const peopleById = derived(db, $db => new Map($db.people.map(p => [p.id, p])));

const uid = () => Math.random().toString(36).slice(2, 10);
const now = () => new Date().toISOString();
const self = () => {
	const person = get(me);
	if (!person) throw new Error('Not signed in');
	return person;
};

export function resetDemo() {
	db.set(seed());
}

// --- Sign-in -----------------------------------------------------------------

export const isMitEmail = (email: string) => /^[a-z0-9._-]{2,}@mit\.edu$/i.test(email.trim());

/**
 * Prototype sign-in: no email is sent and nothing is verified. A real version
 * would look the role up from the roster; here a new address picks one to preview.
 */
export function signIn(email: string, name?: string, role: Role = 'member'): Person {
	const address = email.trim().toLowerCase();
	if (!isMitEmail(address)) throw new Error('Use your @mit.edu address.');
	let person = get(db).people.find(p => p.email === address);
	if (!person) {
		const id = address.split('@')[0];
		person = {
			id, email: address, role, year: '', course: '',
			name: name?.trim() || id, joined: now().slice(0, 10)
		};
		db.update(d => ({ ...d, people: [...d.people, person!] }));
	}
	sessionId.set(person.id);
	return person;
}

export function signOut() {
	sessionId.set(null);
}

/** Returns a message when the change is refused. */
export function setRole(personId: string, role: Role): string | undefined {
	if (!can(self().role, 'roles')) return;
	const organizer = can(role, 'card');
	if (!organizer && get(db).cohorts.some(c => c.facilitatorIds.includes(personId))) {
		return 'Facilitators are organizers. Remove them from their cohort first.';
	}
	// Organizers get card access: promotion opens a request, demotion ends it.
	db.update(d => ({
		...d,
		people: d.people.map(p => (p.id === personId ? { ...p, role, card: organizer ? (p.card ?? 'requested') : undefined } : p))
	}));
}

export function requestCard() {
	const person = self();
	if (!can(person.role, 'card') || person.card) return;
	db.update(d => ({ ...d, people: d.people.map(p => (p.id === person.id ? { ...p, card: 'requested' } : p)) }));
}

export function setCard(personId: string, card: CardStatus) {
	if (!can(self().role, 'approvals')) return;
	db.update(d => ({ ...d, people: d.people.map(p => (p.id === personId && can(p.role, 'card') ? { ...p, card } : p)) }));
}

export function updateProfile(patch: Pick<Person, 'name' | 'year' | 'course'>) {
	const id = self().id;
	db.update(d => ({ ...d, people: d.people.map(p => (p.id === id ? { ...p, ...patch } : p)) }));
}

// --- Events ------------------------------------------------------------------

export function canSee(audience: Audience, role: Role): boolean {
	if (audience === 'members') return can(role, 'memberEvents');
	if (audience === 'organizers') return can(role, 'organizerEvents');
	return true;
}

const toggle = (list: string[] = [], id: string) =>
	list.includes(id) ? list.filter(item => item !== id) : [...list, id];

export function toggleRsvp(eventId: string) {
	const id = self().id;
	db.update(d => ({ ...d, rsvps: { ...d.rsvps, [eventId]: toggle(d.rsvps[eventId], id) } }));
}

export function toggleCheckin(eventId: string, personId: string) {
	if (!can(self().role, 'checkin')) return;
	db.update(d => ({ ...d, checkins: { ...d.checkins, [eventId]: toggle(d.checkins[eventId], personId) } }));
}

/** Weekly cohort sessions as calendar entries for one cohort. */
export function cohortSessions(d: Database, cohortId: string, weeks: number, weekStart: (week: number) => Date): PortalEvent[] {
	const cohort = d.cohorts.find(c => c.id === cohortId);
	if (!cohort) return [];
	return Array.from({ length: weeks }, (_, index) => {
		const week = index + 1;
		const day = weekStart(week);
		while (day.getUTCDay() !== cohort.day) day.setUTCDate(day.getUTCDate() + 1);
		const date = day.toISOString().slice(0, 10);
		// Eastern offset: daylight time ends November 1, 2026.
		const offset = date < '2026-11-01' ? '-04:00' : '-05:00';
		const start = new Date(`${date}T${cohort.time}:00${offset}`).toISOString();
		const end = new Date(new Date(start).getTime() + 90 * 60000).toISOString();
		return {
			id: `aisf-${cohort.id}-${week}`, title: `AISF Week ${week} · Cohort ${cohort.id}`,
			start, end, location: cohort.room, audience: 'fellows', source: 'aisf'
		};
	});
}

// --- Forum -------------------------------------------------------------------

export function addComment(postId: string, body: string, extra: { parentId?: string; quote?: string } = {}) {
	const comment: Comment = {
		id: uid(), postId, authorId: self().id, createdAt: now(), body: body.trim(),
		votes: {}, reactions: {}, ...extra
	};
	db.update(d => ({ ...d, comments: [...d.comments, comment] }));
}

export function vote(commentId: string, value: 1 | -1) {
	const id = self().id;
	db.update(d => ({
		...d,
		comments: d.comments.map(c => {
			if (c.id !== commentId) return c;
			const votes = { ...c.votes };
			if (votes[id] === value) delete votes[id];
			else votes[id] = value;
			return { ...c, votes };
		})
	}));
}

export function react(commentId: string, key: ReactionKey) {
	const id = self().id;
	db.update(d => ({
		...d,
		comments: d.comments.map(c =>
			c.id === commentId ? { ...c, reactions: { ...c.reactions, [key]: toggle(c.reactions[key], id) } } : c)
	}));
}

export function addAnnotation(annotation: Pick<Annotation, 'postId' | 'para' | 'start' | 'end' | 'reaction' | 'note'>) {
	const author = self().id;
	db.update(d => {
		// Reacting twice to the same span with the same reaction removes it.
		const same = d.annotations.find(a => a.authorId === author && a.postId === annotation.postId &&
			a.para === annotation.para && a.start === annotation.start && a.end === annotation.end &&
			!a.note && !annotation.note && a.reaction === annotation.reaction);
		if (same) return { ...d, annotations: d.annotations.filter(a => a !== same) };
		return { ...d, annotations: [...d.annotations, { ...annotation, id: uid(), authorId: author, createdAt: now() }] };
	});
}

export function removeAnnotation(id: string) {
	const author = self().id;
	db.update(d => ({ ...d, annotations: d.annotations.filter(a => a.id !== id || a.authorId !== author) }));
}

export function addPost(title: string, text: string, url?: string) {
	if (!can(self().role, 'post')) return;
	const paragraphs = text.split(/\n\s*\n/).map(p => p.trim().replace(/\s+/g, ' ')).filter(Boolean);
	const id = uid();
	let source: Post['source'];
	try {
		if (url) source = { label: new URL(url).hostname.replace(/^www\./, ''), url: new URL(url).href };
	} catch {
		source = undefined; // A malformed link is dropped rather than rendered.
	}
	db.update(d => ({ ...d, posts: [{ id, title: title.trim(), authorId: self().id, createdAt: now(), source, paragraphs }, ...d.posts] }));
	return id;
}

// --- Forecasts ---------------------------------------------------------------

export function placeForecast(questionId: string, p: number) {
	const personId = self().id;
	db.update(d => ({
		...d,
		forecasts: [
			...d.forecasts.filter(f => !(f.questionId === questionId && f.personId === personId)),
			{ questionId, personId, p: Math.min(0.99, Math.max(0.01, p)), at: now() }
		]
	}));
}

export function resolveQuestion(questionId: string, outcome: boolean) {
	if (!can(self().role, 'resolve')) return;
	db.update(d => ({
		...d,
		questions: d.questions.map(q => (q.id === questionId ? { ...q, outcome, resolvedAt: now().slice(0, 10) } : q))
	}));
}

// --- AISF --------------------------------------------------------------------

export function submitWeeklyForm(form: Omit<WeeklyForm, 'id' | 'personId' | 'at'>) {
	const personId = self().id;
	db.update(d => ({
		...d,
		forms: [
			...d.forms.filter(f => !(f.personId === personId && f.week === form.week)),
			{ ...form, id: uid(), personId, at: now().slice(0, 10) }
		]
	}));
}

export function setRegister(personId: string, week: number, status: RegisterStatus | null) {
	const by = self();
	if (!can(by.role, 'register')) return;
	db.update(d => ({
		...d,
		register: [
			...d.register.filter(r => !(r.personId === personId && r.week === week)),
			...(status ? [{ personId, week, status, by: by.id }] : [])
		]
	}));
}

export function requestSwitch(request: { kind: 'makeup' | 'permanent'; week?: number; to: string; reason: string }) {
	const person = self();
	if (!person.cohortId) return;
	db.update(d => ({
		...d,
		switches: [{ ...request, id: uid(), personId: person.id, from: person.cohortId!, status: 'pending', at: now().slice(0, 10) }, ...d.switches]
	}));
}

/** Seats taken in a cohort, counting only its regular fellows. */
export const cohortSize = (d: Database, cohortId: string) => d.people.filter(p => p.cohortId === cohortId).length;

export function reviewSwitch(id: string, approve: boolean): string | undefined {
	const reviewer = self();
	if (!can(reviewer.role, 'approvals')) return;
	const d = get(db);
	const request = d.switches.find(s => s.id === id);
	if (!request || request.status !== 'pending') return;
	const target = d.cohorts.find(c => c.id === request.to);
	if (approve && request.kind === 'permanent' && target && cohortSize(d, target.id) >= target.capacity) {
		return `Cohort ${target.id} is full (${target.capacity}).`;
	}
	db.update(current => ({
		...current,
		switches: current.switches.map(s => (s.id === id ? { ...s, status: approve ? 'approved' : 'declined', reviewedBy: reviewer.id } : s)),
		people: approve && request.kind === 'permanent'
			? current.people.map(p => (p.id === request.personId ? { ...p, cohortId: request.to } : p))
			: current.people,
		register: approve && request.kind === 'makeup' && request.week
			? [...current.register.filter(r => !(r.personId === request.personId && r.week === request.week)),
				{ personId: request.personId, week: request.week, status: 'makeup' as const, by: reviewer.id }]
			: current.register
	}));
}

export function setDecision(applicationId: string, decision: Decision | undefined) {
	if (!can(self().role, 'applications')) return;
	db.update(d => ({ ...d, applications: d.applications.map(a => (a.id === applicationId ? { ...a, decision } : a)) }));
}

export function applyForMembership(why: string) {
	const personId = self().id;
	db.update(d => ({
		...d,
		membership: [{ id: uid(), personId, why: why.trim(), status: 'pending', at: now().slice(0, 10) }, ...d.membership]
	}));
}

export function reviewMembership(id: string, approve: boolean) {
	if (!can(self().role, 'approvals')) return;
	db.update(d => {
		const application = d.membership.find(m => m.id === id);
		if (!application) return d;
		return {
			...d,
			membership: d.membership.map(m => (m.id === id ? { ...m, status: approve ? 'approved' : 'declined' } : m)),
			// Approval promotes a fellow to member; their cohort assignment is kept.
			people: approve ? d.people.map(p => (p.id === application.personId && p.role === 'fellow' ? { ...p, role: 'member' } : p)) : d.people
		};
	});
}

// --- Job board ---------------------------------------------------------------

const runsJob = (job: Job, person: Person) => job.leadIds.includes(person.id) || can(person.role, 'roles');

export function addJob(job: Pick<Job, 'title' | 'description' | 'area' | 'leadIds' | 'contactId' | 'wanted' | 'due'>) {
	if (!can(self().role, 'postJob') || !job.leadIds.includes(job.contactId)) return;
	db.update(d => ({
		...d,
		jobs: [{ ...job, id: uid(), helperIds: [], status: 'open', createdAt: now(), updates: [] }, ...d.jobs]
	}));
}

const editJob = (jobId: string, change: (job: Job, person: Person) => Job) => {
	const person = self();
	db.update(d => ({ ...d, jobs: d.jobs.map(job => (job.id === jobId ? change(job, person) : job)) }));
};

export function toggleHelp(jobId: string) {
	editJob(jobId, (job, person) =>
		job.status === 'open' && !job.leadIds.includes(person.id) && can(person.role, 'jobs')
			? { ...job, helperIds: toggle(job.helperIds, person.id) } : job);
}

export function addJobUpdate(jobId: string, body: string) {
	editJob(jobId, (job, person) =>
		runsJob(job, person) && body.trim()
			? { ...job, updates: [...job.updates, { id: uid(), authorId: person.id, at: now(), body: body.trim() }] } : job);
}

export function setJobStatus(jobId: string, status: Job['status']) {
	editJob(jobId, (job, person) => (runsJob(job, person) ? { ...job, status } : job));
}

// --- One-on-ones -------------------------------------------------------------

/** Who this person can ask for a one-on-one: fellows their facilitators, everyone else any member plus their own fellows. */
export function canMeet(d: Database, person: Person): Person[] {
	const facilitators = (cohortId?: string) => d.cohorts.find(c => c.id === cohortId)?.facilitatorIds ?? [];
	const mine = new Set(d.cohorts.filter(c => c.facilitatorIds.includes(person.id)).map(c => c.id));
	return d.people
		.filter(p => p.id !== person.id && (person.role === 'fellow'
			? facilitators(person.cohortId).includes(p.id)
			: p.role !== 'fellow' || (!!p.cohortId && mine.has(p.cohortId))))
		.sort((a, b) => a.name.localeCompare(b.name));
}

export function bookMeeting(withId: string, at: string, place: string, note: string) {
	const person = self();
	if (!canMeet(get(db), person).some(p => p.id === withId)) return;
	const meeting: Meeting = {
		id: uid(), a: person.id, b: withId, at, place: place.trim() || undefined, note: note.trim() || undefined,
		status: 'proposed', proposedBy: person.id, createdAt: now()
	};
	db.update(d => ({ ...d, meetings: [meeting, ...d.meetings] }));
}

const editMeeting = (id: string, change: (meeting: Meeting, personId: string) => Meeting) => {
	const personId = self().id;
	db.update(d => ({
		...d,
		meetings: d.meetings.map(m => (m.id === id && (m.a === personId || m.b === personId) ? change(m, personId) : m))
	}));
};

export function proposeTime(id: string, at: string, place: string) {
	editMeeting(id, (m, personId) => ({ ...m, at, place: place.trim() || m.place, status: 'proposed', proposedBy: personId }));
}

/** Only the person who did not propose the time can accept it; either can decline. */
export function respondMeeting(id: string, accept: boolean) {
	editMeeting(id, (m, personId) =>
		!accept ? { ...m, status: 'declined' }
			: m.status === 'proposed' && m.proposedBy !== personId ? { ...m, status: 'confirmed' } : m);
}

export function pairingPool(d: Database, kind: PairingKind): string[] {
	if (kind === 'facilitators') return d.people.filter(p => p.cohortId).map(p => p.id);
	return d.people
		.filter(p => (kind === 'organizers' ? ROLES[p.role].rank >= ROLES.organizer.rank : p.role === 'member'))
		.map(p => p.id);
}

export function runPairing(kind: PairingKind) {
	const by = self();
	if (!can(by.role, 'pairing')) return;
	db.update(d => {
		const roundId = uid();
		const earlier = new Set(d.rounds.filter(r => r.kind === kind).map(r => r.id));
		const previous = d.meetings.filter(m => m.roundId && earlier.has(m.roundId)).map((m): [string, string] => [m.a, m.b]);
		const { pairs, unpaired } = kind === 'facilitators'
			? { pairs: pairFellows(d.cohorts, d.people.filter(p => p.cohortId)), unpaired: [] }
			: pairUp(pairingPool(d, kind), previous);
		return {
			...d,
			rounds: [{ id: roundId, kind, at: now().slice(0, 10), by: by.id, unpaired }, ...d.rounds],
			meetings: [
				...pairs.map(([a, b]): Meeting => ({ id: uid(), a, b, roundId, status: 'open', createdAt: now() })),
				...d.meetings
			]
		};
	});
}
