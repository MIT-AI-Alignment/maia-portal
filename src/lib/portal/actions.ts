// Every change a signed-in person can make to the portal, as plain functions from
// the current database to the next one. The browser runs them for an instant
// result; the server runs the same function against the real database and is the
// one that counts, so each action checks the actor's permissions itself and
// treats its arguments as untrusted.
import { CARD, DECISIONS, PAIRINGS, REACTIONS, ROLES, can } from './model.ts';
import { pairFellows, pairUp } from './pairing.ts';
import type {
	Annotation, Audience, CardStatus, Comment, Database, Decision, Job, Meeting, PairingKind, Person,
	PortalEvent, Post, ReactionKey, RegisterStatus, Role, WeeklyForm
} from './model.ts';

export type Ctx = { d: Database; me: Person; uid: () => string; now: () => string };
/** The next database, a message when the change is refused, or nothing when it does not apply. */
type Out = Database | string | void;

const toggle = (list: string[] = [], id: string) =>
	list.includes(id) ? list.filter(item => item !== id) : [...list, id];
const text = (value: unknown, max = 4000) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const whole = (value: unknown) => typeof value === 'number' && Number.isInteger(value);
const has = (options: object, value: unknown): boolean => typeof value === 'string' && Object.hasOwn(options, value);

// --- Helpers the pages share ---------------------------------------------------

export const isMitEmail = (email: string) => /^[a-z0-9._-]{2,}@mit\.edu$/i.test(email.trim());

export function canSee(audience: Audience, role: Role): boolean {
	if (audience === 'members') return can(role, 'memberEvents');
	if (audience === 'organizers') return can(role, 'organizerEvents');
	return true;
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
		const end = new Date(new Date(start).getTime() + 120 * 60000).toISOString();
		return {
			id: `aisf-${cohort.id}-${week}`, title: `AISF Week ${week} · Cohort ${cohort.id}`,
			start, end, location: cohort.room, audience: 'fellows', source: 'aisf'
		};
	});
}

/** Seats taken in a cohort, counting only its regular fellows. */
export const cohortSize = (d: Database, cohortId: string) => d.people.filter(p => p.cohortId === cohortId).length;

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

export function pairingPool(d: Database, kind: PairingKind): string[] {
	if (kind === 'facilitators') return d.people.filter(p => p.cohortId).map(p => p.id);
	return d.people
		.filter(p => (kind === 'organizers' ? ROLES[p.role].rank >= ROLES.organizer.rank : p.role === 'member'))
		.map(p => p.id);
}

const runsJob = (job: Job, person: Person) => job.leadIds.includes(person.id) || can(person.role, 'roles');
const editJob = ({ d }: Ctx, jobId: string, change: (job: Job) => Job): Database =>
	({ ...d, jobs: d.jobs.map(job => (job.id === jobId ? change(job) : job)) });
const editMeeting = ({ d, me }: Ctx, id: string, change: (meeting: Meeting) => Meeting): Database =>
	({ ...d, meetings: d.meetings.map(m => (m.id === id && (m.a === me.id || m.b === me.id) ? change(m) : m)) });
const validTime = (at: unknown): at is string => typeof at === 'string' && !Number.isNaN(Date.parse(at));

// --- Actions -------------------------------------------------------------------

export const ACTIONS = {
	setRole({ d, me }: Ctx, personId: string, role: Role): Out {
		if (!can(me.role, 'roles') || !has(ROLES, role)) return;
		const organizer = can(role, 'card');
		if (!organizer && d.cohorts.some(c => c.facilitatorIds.includes(personId))) {
			return 'Facilitators are organizers. Remove them from their cohort first.';
		}
		// Organizers get card access: promotion opens a request, demotion ends it.
		return {
			...d,
			people: d.people.map(p => (p.id === personId ? { ...p, role, card: organizer ? (p.card ?? 'requested') : undefined } : p))
		};
	},

	requestCard({ d, me }: Ctx): Out {
		if (!can(me.role, 'card') || me.card) return;
		return { ...d, people: d.people.map(p => (p.id === me.id ? { ...p, card: 'requested' } : p)) };
	},

	setCard({ d, me }: Ctx, personId: string, card: CardStatus): Out {
		if (!can(me.role, 'approvals') || !has(CARD, card)) return;
		return { ...d, people: d.people.map(p => (p.id === personId && can(p.role, 'card') ? { ...p, card } : p)) };
	},

	updateProfile({ d, me }: Ctx, patch: Pick<Person, 'name' | 'year' | 'course'>): Out {
		const name = text(patch?.name, 80);
		if (!name) return;
		const next = { name, year: text(patch.year, 40), course: text(patch.course, 80) };
		return { ...d, people: d.people.map(p => (p.id === me.id ? { ...p, ...next } : p)) };
	},

	toggleRsvp({ d, me }: Ctx, eventId: string): Out {
		if (!text(eventId, 200)) return;
		return { ...d, rsvps: { ...d.rsvps, [eventId]: toggle(d.rsvps[eventId], me.id) } };
	},

	toggleCheckin({ d, me }: Ctx, eventId: string, personId: string): Out {
		if (!can(me.role, 'checkin') || !text(eventId, 200) || !d.people.some(p => p.id === personId)) return;
		return { ...d, checkins: { ...d.checkins, [eventId]: toggle(d.checkins[eventId], personId) } };
	},

	addComment({ d, me, uid, now }: Ctx, postId: string, body: string, extra?: { parentId?: string; quote?: string } | null): Out {
		const parentId = extra?.parentId ?? undefined;
		if (!text(body) || !d.posts.some(p => p.id === postId)) return;
		if (parentId && !d.comments.some(c => c.id === parentId && c.postId === postId)) return;
		const comment: Comment = {
			id: uid(), postId, parentId, authorId: me.id, createdAt: now(), body: text(body),
			quote: text(extra?.quote, 1000) || undefined, votes: {}, reactions: {}
		};
		return { ...d, comments: [...d.comments, comment] };
	},

	vote({ d, me }: Ctx, commentId: string, value: 1 | -1): Out {
		if (value !== 1 && value !== -1) return;
		return {
			...d,
			comments: d.comments.map(c => {
				if (c.id !== commentId) return c;
				const votes = { ...c.votes };
				if (votes[me.id] === value) delete votes[me.id];
				else votes[me.id] = value;
				return { ...c, votes };
			})
		};
	},

	react({ d, me }: Ctx, commentId: string, key: ReactionKey): Out {
		if (!has(REACTIONS, key)) return;
		return {
			...d,
			comments: d.comments.map(c =>
				c.id === commentId ? { ...c, reactions: { ...c.reactions, [key]: toggle(c.reactions[key], me.id) } } : c)
		};
	},

	addAnnotation({ d, me, uid, now }: Ctx, annotation: Pick<Annotation, 'postId' | 'para' | 'start' | 'end' | 'reaction' | 'note'>): Out {
		const { postId, para, start, end } = annotation ?? {};
		const reaction = annotation.reaction ?? undefined;
		const note = text(annotation.note, 2000) || undefined;
		const paragraph = d.posts.find(p => p.id === postId)?.paragraphs[para];
		if (paragraph === undefined || !whole(start) || !whole(end) || start < 0 || end <= start || end > paragraph.length) return;
		if (reaction ? !has(REACTIONS, reaction) : !note) return;
		// Reacting twice to the same span with the same reaction removes it.
		const same = d.annotations.find(a => a.authorId === me.id && a.postId === postId &&
			a.para === para && a.start === start && a.end === end && !a.note && !note && a.reaction === reaction);
		if (same) return { ...d, annotations: d.annotations.filter(a => a !== same) };
		return { ...d, annotations: [...d.annotations, { id: uid(), postId, para, start, end, reaction, note, authorId: me.id, createdAt: now() }] };
	},

	removeAnnotation({ d, me }: Ctx, id: string): Out {
		return { ...d, annotations: d.annotations.filter(a => a.id !== id || a.authorId !== me.id) };
	},

	addPost({ d, me, uid, now }: Ctx, title: string, body: string, url?: string | null): Out {
		if (!can(me.role, 'post') || !text(title, 200)) return;
		const paragraphs = text(body, 60000).split(/\n\s*\n/).map(p => p.trim().replace(/\s+/g, ' ')).filter(Boolean);
		if (!paragraphs.length) return;
		let source: Post['source'];
		try {
			// Only web links: a malformed or script link is dropped rather than rendered.
			const link = url ? new URL(url) : undefined;
			if (link && /^https?:$/.test(link.protocol)) source = { label: link.hostname.replace(/^www\./, ''), url: link.href };
		} catch {
			source = undefined;
		}
		return { ...d, posts: [{ id: uid(), title: text(title, 200), authorId: me.id, createdAt: now(), source, paragraphs }, ...d.posts] };
	},

	placeForecast({ d, me, now }: Ctx, questionId: string, p: number): Out {
		const question = d.questions.find(q => q.id === questionId);
		if (!question || question.outcome !== undefined || typeof p !== 'number' || !Number.isFinite(p)) return;
		return {
			...d,
			forecasts: [
				...d.forecasts.filter(f => !(f.questionId === questionId && f.personId === me.id)),
				{ questionId, personId: me.id, p: Math.min(0.99, Math.max(0.01, p)), at: now() }
			]
		};
	},

	resolveQuestion({ d, me, now }: Ctx, questionId: string, outcome: boolean): Out {
		if (!can(me.role, 'resolve') || typeof outcome !== 'boolean') return;
		return {
			...d,
			questions: d.questions.map(q => (q.id === questionId ? { ...q, outcome, resolvedAt: now().slice(0, 10) } : q))
		};
	},

	submitWeeklyForm({ d, me, uid, now }: Ctx, form: Omit<WeeklyForm, 'id' | 'personId' | 'at'>): Out {
		const ratings = [form?.session, form?.readings, form?.facilitation];
		if (!me.cohortId || !whole(form.week) || !ratings.every(n => whole(n) && n >= 1 && n <= 7)) return;
		const mine: WeeklyForm = {
			id: uid(), personId: me.id, week: form.week, cohortId: me.cohortId,
			session: form.session, readings: form.readings, facilitation: form.facilitation,
			takeaway: text(form.takeaway), improve: text(form.improve), at: now().slice(0, 10)
		};
		return { ...d, forms: [...d.forms.filter(f => !(f.personId === me.id && f.week === form.week)), mine] };
	},

	setRegister({ d, me }: Ctx, personId: string, week: number, status: RegisterStatus | null): Out {
		if (!can(me.role, 'register') || !whole(week) || !d.people.some(p => p.id === personId)) return;
		if (status && !['present', 'absent', 'makeup', 'excused'].includes(status)) return;
		return {
			...d,
			register: [
				...d.register.filter(r => !(r.personId === personId && r.week === week)),
				...(status ? [{ personId, week, status, by: me.id }] : [])
			]
		};
	},

	requestSwitch({ d, me, uid, now }: Ctx, request: { kind: 'makeup' | 'permanent'; week?: number | null; to: string; reason: string }): Out {
		const kind = request?.kind;
		if (!me.cohortId || (kind !== 'makeup' && kind !== 'permanent') || !d.cohorts.some(c => c.id === request.to)) return;
		const week = whole(request.week) ? request.week ?? undefined : undefined;
		return {
			...d,
			switches: [
				{ id: uid(), personId: me.id, kind, week, from: me.cohortId, to: request.to, reason: text(request.reason, 2000), status: 'pending', at: now().slice(0, 10) },
				...d.switches
			]
		};
	},

	reviewSwitch({ d, me }: Ctx, id: string, approve: boolean): Out {
		if (!can(me.role, 'approvals')) return;
		const request = d.switches.find(s => s.id === id);
		if (!request || request.status !== 'pending') return;
		const target = d.cohorts.find(c => c.id === request.to);
		if (approve && request.kind === 'permanent' && target && cohortSize(d, target.id) >= target.capacity) {
			return `Cohort ${target.id} is full (${target.capacity}).`;
		}
		return {
			...d,
			switches: d.switches.map(s => (s.id === id ? { ...s, status: approve ? 'approved' : 'declined', reviewedBy: me.id } : s)),
			people: approve && request.kind === 'permanent'
				? d.people.map(p => (p.id === request.personId ? { ...p, cohortId: request.to } : p))
				: d.people,
			register: approve && request.kind === 'makeup' && request.week
				? [...d.register.filter(r => !(r.personId === request.personId && r.week === request.week)),
					{ personId: request.personId, week: request.week, status: 'makeup' as const, by: me.id }]
				: d.register
		};
	},

	setDecision({ d, me }: Ctx, applicationId: string, decision?: Decision | null): Out {
		if (!can(me.role, 'applications')) return;
		if (decision && !(DECISIONS as readonly string[]).includes(decision)) return;
		return { ...d, applications: d.applications.map(a => (a.id === applicationId ? { ...a, decision: decision ?? undefined } : a)) };
	},

	applyForMembership({ d, me, uid, now }: Ctx, why: string): Out {
		if (me.role !== 'fellow' || !text(why) || d.membership.some(m => m.personId === me.id && m.status === 'pending')) return;
		return {
			...d,
			membership: [{ id: uid(), personId: me.id, why: text(why), status: 'pending', at: now().slice(0, 10) }, ...d.membership]
		};
	},

	reviewMembership({ d, me }: Ctx, id: string, approve: boolean): Out {
		if (!can(me.role, 'approvals')) return;
		const application = d.membership.find(m => m.id === id);
		if (!application) return;
		return {
			...d,
			membership: d.membership.map(m => (m.id === id ? { ...m, status: approve ? 'approved' : 'declined' } : m)),
			// Approval promotes a fellow to member; their cohort assignment is kept.
			people: approve ? d.people.map(p => (p.id === application.personId && p.role === 'fellow' ? { ...p, role: 'member' } : p)) : d.people
		};
	},

	addJob({ d, me, uid, now }: Ctx, job: Pick<Job, 'title' | 'description' | 'area' | 'leadIds' | 'contactId' | 'wanted' | 'due'>): Out {
		const leadIds = Array.isArray(job?.leadIds) ? job.leadIds.filter(id => d.people.some(p => p.id === id && can(p.role, 'postJob'))) : [];
		if (!can(me.role, 'postJob') || !text(job.title, 200) || !leadIds.includes(job.contactId)) return;
		const listing: Job = {
			id: uid(), title: text(job.title, 200), description: text(job.description), area: text(job.area, 40),
			leadIds, contactId: job.contactId, helperIds: [],
			wanted: whole(job.wanted) && job.wanted! > 0 ? job.wanted ?? undefined : undefined,
			due: /^\d{4}-\d{2}-\d{2}$/.test(job.due ?? '') ? job.due ?? undefined : undefined,
			status: 'open', createdAt: now(), updates: []
		};
		return { ...d, jobs: [listing, ...d.jobs] };
	},

	toggleHelp(ctx: Ctx, jobId: string): Out {
		const { me } = ctx;
		return editJob(ctx, jobId, job =>
			job.status === 'open' && !job.leadIds.includes(me.id) && can(me.role, 'jobs')
				? { ...job, helperIds: toggle(job.helperIds, me.id) } : job);
	},

	addJobUpdate(ctx: Ctx, jobId: string, body: string): Out {
		const { me, uid, now } = ctx;
		if (!text(body)) return;
		return editJob(ctx, jobId, job =>
			runsJob(job, me) ? { ...job, updates: [...job.updates, { id: uid(), authorId: me.id, at: now(), body: text(body) }] } : job);
	},

	setJobStatus(ctx: Ctx, jobId: string, status: Job['status']): Out {
		if (status !== 'open' && status !== 'closed') return;
		return editJob(ctx, jobId, job => (runsJob(job, ctx.me) ? { ...job, status } : job));
	},

	bookMeeting({ d, me, uid, now }: Ctx, withId: string, at: string, place: string, note: string): Out {
		if (!validTime(at) || !canMeet(d, me).some(p => p.id === withId)) return;
		const meeting: Meeting = {
			id: uid(), a: me.id, b: withId, at, place: text(place, 120) || undefined, note: text(note, 1000) || undefined,
			status: 'proposed', proposedBy: me.id, createdAt: now()
		};
		return { ...d, meetings: [meeting, ...d.meetings] };
	},

	proposeTime(ctx: Ctx, id: string, at: string, place: string): Out {
		if (!validTime(at)) return;
		return editMeeting(ctx, id, m => ({ ...m, at, place: text(place, 120) || m.place, status: 'proposed', proposedBy: ctx.me.id }));
	},

	/** Only the person who did not propose the time can accept it; either can decline. */
	respondMeeting(ctx: Ctx, id: string, accept: boolean): Out {
		return editMeeting(ctx, id, m =>
			!accept ? { ...m, status: 'declined' }
				: m.status === 'proposed' && m.proposedBy !== ctx.me.id ? { ...m, status: 'confirmed' } : m);
	},

	runPairing({ d, me, uid, now }: Ctx, kind: PairingKind): Out {
		if (!can(me.role, 'pairing') || !has(PAIRINGS, kind)) return;
		const roundId = uid();
		const earlier = new Set(d.rounds.filter(r => r.kind === kind).map(r => r.id));
		const previous = d.meetings.filter(m => m.roundId && earlier.has(m.roundId)).map((m): [string, string] => [m.a, m.b]);
		const { pairs, unpaired } = kind === 'facilitators'
			? { pairs: pairFellows(d.cohorts, d.people.filter(p => p.cohortId)), unpaired: [] }
			: pairUp(pairingPool(d, kind), previous);
		return {
			...d,
			rounds: [{ id: roundId, kind, at: now().slice(0, 10), by: me.id, unpaired }, ...d.rounds],
			meetings: [
				...pairs.map(([a, b]): Meeting => ({ id: uid(), a, b, roundId, status: 'open', createdAt: now() })),
				...d.meetings
			]
		};
	}
};

export type ActionName = keyof typeof ACTIONS;

/** Ids for one action: a random prefix from the browser plus a counter, so both sides agree on them. */
export function ids(nonce: string, made: string[] = []) {
	return () => {
		const id = nonce + made.length.toString(36);
		made.push(id);
		return id;
	};
}
