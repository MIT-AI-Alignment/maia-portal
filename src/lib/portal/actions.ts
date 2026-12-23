// Every change a signed-in person can make to the portal, as plain functions from
// the current database to the next one. The browser runs them for an instant
// result; the server runs the same function against the real database and is the
// one that counts, so each action checks the actor's permissions itself and
// treats its arguments as untrusted.
import { originalPost } from './sameArticle.ts';
import { ROUNDS, settled } from './rounds.ts';
import { SCORE_FLOOR, scoreOf } from './karma.ts';
import { readsFeedback } from './feedback.ts';
import { AUDIENCES, FEEDBACK_LENGTH, UPDATE_LENGTH, NUDGE_DAYS, inAudience, mayAnswer, pollOpen, driveFolder, googleDoc, slackId, slackName, CARD, CONTEXT_AXES, EXEC_AXES, MAX_SCORE, TERM, COLUMN_TYPES, CONTACT, DECISIONS, FINAL_DECISIONS, REVIEW_STAGES, MEASURES, PAGE_KINDS, PAIRINGS, REACTIONS, ROLES, STANCES, MAX_POST, can, directsAisf, editsPost, isExample } from './model.ts';
import { notOpenFor } from './opening.ts';
import { didAisf, fewSessions, ownDecision, settleDecision } from './decisionRule.ts';
import { fits, ownFellows, rankingOf, standingsOf, toRank } from './ranking.ts';
import { pickStage, settleStage } from './reviewStage.ts';
import { editsUpdate, newsKey, postsUpdates } from './updates.ts';
import { GRACE_DAYS, areaOf, areasOf, automatic, countedFor, placesOf, withoutParts, canSeeProject, daysQuiet, editsEntry, iconFor, leadsProject, listsProject, onProject, PROJECT_ICONS } from './projects.ts';
import { activity } from './activity.ts';
import { publishedDay } from './articleDate.ts';
import { PULSE_LENGTH, pulseNow, pulses, writesPulse } from './pulse.ts';
import { ALL_MEMBERS, absentKey, addsForAll, canEditEvent, eventProjects, isKind, meetingProject } from './events.ts';
import { seesMeetings } from './meetings.ts';
import { topicsIn } from './topics.ts';
import { FEATURES, featureOn } from './features.ts';
import { COURSES, YEARS } from './courses.ts';
import { classOf } from './studies.ts';
import { dayKey, oneLine } from './format.ts';
import { involvementTerm, termName, withRole } from './involvement.ts';
import { memberTerm } from './reviewCycle.ts';
import { dinnerGroups, encode, matchByAvailability, pairFellows, pairUp, sharedSlots, stretches, week } from './pairing.ts';
import type {
	PollAudience,
	Standing,
	Annotation, Audience, CardStatus, Cell, ChartSpec, ContextAxis, Column, ColumnType, Comment, Contact, Database, Decision, FeatureId, Feedback, LogEntry, Meeting, PageKind, PairingKind, Person,
	PortalEvent, Post, Project, ProjectFacts, ProjectPage, ProjectUpdate, Question, ReactionKey, RegisterStatus, Role, Row, Stance, WeeklyForm
} from './model.ts';

/** The notification channels someone turned off. At least one stays on: a choice that turns all of them off keeps the old one. */
function channelsOff(asked: unknown, was: Contact[] | undefined): Contact[] | undefined {
	if (!Array.isArray(asked)) return was;
	const off = (Object.keys(CONTACT) as Contact[]).filter(channel => asked.includes(channel));
	return off.length < Object.keys(CONTACT).length ? off : was;
}

/** Who may check people in to an event: organizers and exec, whoever added it (its host), and the leads and
 * others on the event's own project. */
export function runsCheckin(d: Database, me: Person, eventId: string): boolean {
	const event = d.events.find(e => e.id === eventId);
	const project = d.projects.find(p => p.id === event?.projectId);
	return can(me.role, 'checkin') || event?.createdBy === me.id || (!!project && onProject(project, me.id));
}

export type Ctx = { d: Database; me: Person; uid: () => string; now: () => string };
/** The next database, a message when the change is refused, or nothing when it does not apply. */
type Out = Database | string | void;

const toggle = (list: string[] = [], id: string) =>
	list.includes(id) ? list.filter(item => item !== id) : [...list, id];
const text = (value: unknown, max = 4000) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
/** An email address, lower-cased, or nothing when it does not look like one. */
const address = (value: unknown) => {
	const found = text(value, 120).toLowerCase();
	return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(found) ? found : undefined;
};
const whole = (value: unknown) => typeof value === 'number' && Number.isInteger(value);
const has = (options: object, value: unknown): boolean => typeof value === 'string' && Object.hasOwn(options, value);

// --- Helpers the pages share ---------------------------------------------------

export const isMitEmail = (email: string) => /^[a-z0-9._-]{2,}@mit\.edu$/i.test(email.trim());

export function canSee(audience: Audience, role: Role): boolean {
	if (audience === 'members') return can(role, 'memberEvents');
	if (audience === 'organizers') return can(role, 'organizerEvents');
	if (audience === 'exec') return can(role, 'approvals');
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
			id: `aisf-${cohort.id}-${week}`, title: `AISF Week ${week}, Cohort ${cohort.id}`,
			start, end, location: cohort.rooms?.[week] ?? cohort.room, audience: 'fellows', source: 'aisf'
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
		// A Big and their Little can always meet.
		.concat(d.people.filter(p => p.id !== person.id && (p.id === person.bigId || p.bigId === person.id)))
		.filter((p, index, list) => list.indexOf(p) === index)
		.sort((a, b) => a.name.localeCompare(b.name));
}

export function pairingPool(d: Database, kind: PairingKind): string[] {
	if (kind === 'facilitators') return d.people.filter(p => p.cohortId).map(p => p.id);
	if (kind === 'weekly') return d.people.filter(p => p.pairUp).map(p => p.id);
	if (kind === 'dinners') return d.people.filter(p => p.dinners).map(p => p.id);
	return d.people
		.filter(p => (kind === 'organizers' ? ROLES[p.role].rank >= ROLES.organizer.rank : p.role === 'member'))
		.map(p => p.id);
}

const editMeeting = ({ d, me }: Ctx, id: string, change: (meeting: Meeting) => Meeting): Database =>
	({ ...d, meetings: d.meetings.map(m => (m.id === id && (m.a === me.id || m.b === me.id) ? change(m) : m)) });
/** A logbook entry as it is kept: a description, hours to the quarter (at most 100) and a date no later than today. */
function logged(entry: { date: string; hours: number; text: string }, now: string) {
	const hours = typeof entry?.hours === 'number' && entry.hours >= 0 ? Math.min(100, Math.round(entry.hours * 4) / 4) : NaN;
	if (!text(entry?.text) || Number.isNaN(hours) || !/^\d{4}-\d{2}-\d{2}$/.test(entry.date ?? '') || entry.date > now.slice(0, 10)) return;
	return { date: entry.date, hours, text: text(entry.text) };
}
/** A note in a project's activity about someone's place on it: no hours, written as "<name> <words>". */
const placed = ({ uid, now }: Ctx, personId: string, status: NonNullable<LogEntry['status']>, words: string): LogEntry =>
	({ id: uid(), authorId: personId, date: now().slice(0, 10), hours: 0, text: words, at: now(), status });
/** An entry in a project's activity by id: one in its logbook, or one the portal counts on its own. */
const entryOf = ({ d, now }: Ctx, project: Project, entryId: string) =>
	project.log.find(entry => entry.id === entryId && !entry.hidden) ?? (entryId.startsWith('auto:') && !project.log.some(entry => entry.id === entryId) ? activity(d, project, new Date(now())).find(entry => entry.id === entryId) : undefined);
/** Applies a change to one project if the actor is on it (or, with `leadOnly`, leads it or is exec). */
function editProject({ d, me }: Ctx, id: string, leadOnly: boolean, change: (project: Project) => Project): Database | void {
	const project = d.projects.find(p => p.id === id);
	if (!project || !canSeeProject(project, me) || !(leadsProject(project, me) || (!leadOnly && onProject(project, me.id)))) return;
	return { ...d, projects: d.projects.map(p => (p.id === id ? change(p) : p)) };
}
/** Changes one page. A page only leads can see can only be changed by leads. */
const editPage = (ctx: Ctx, id: string, pageId: string, change: (page: ProjectPage) => ProjectPage) =>
	editProject(ctx, id, false, project => ({
		...project,
		pages: project.pages.map(page => (page.id === pageId && (!page.leadsOnly || leadsProject(project, ctx.me)) ? change(page) : page))
	}));
const choices = (options: unknown) =>
	Array.isArray(options) ? [...new Set(options.map(option => text(option, 60)).filter(Boolean))].slice(0, 30) : undefined;
/** A cell value that fits its column, or nothing when it is empty or does not fit. */
function clean(column: Column, value: Cell | null): Cell | undefined {
	if (value === null || value === '') return undefined;
	if (column.type === 'check') return value === true ? true : undefined;
	if (column.type === 'number') return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
	if (column.type === 'date') return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
	if (column.type === 'choice') return typeof value === 'string' && column.options?.includes(value) ? value : undefined;
	return text(value, column.type === 'long' ? 10000 : 2000) || undefined;
}
const without = (cells: Record<string, Cell>, key: string, value: Cell | undefined) => {
	const { [key]: _old, ...rest } = cells;
	return value === undefined ? rest : { ...rest, [key]: value };
};
const validTime = (at: unknown): at is string => typeof at === 'string' && !Number.isNaN(Date.parse(at));

// --- Actions -------------------------------------------------------------------

const postParagraphs = (body: string) => text(body, MAX_POST).split(/\n\s*\n/).map(p => p.trim().replace(/\s+/g, ' ')).filter(Boolean);
function postSource(url: string | null | undefined, published: string | null | undefined, at: string): Post['source'] {
	try {
		// Only web links: a malformed or script link is dropped rather than rendered.
		const link = url ? new URL(url) : undefined;
		if (!link || !/^https?:$/.test(link.protocol)) return;
		const date = publishedDay(published, new Date(at));
		return { label: link.hostname.replace(/^www\./, ''), url: link.href, ...(date ? { date } : {}) };
	} catch {
		return;
	}
}

export const ACTIONS = {
	setRole({ d, me, now }: Ctx, personId: string, role: Role): Out {
		if (!can(me.role, 'roles') || !has(ROLES, role)) return;
		const organizer = can(role, 'card');
		if (!organizer && d.cohorts.some(c => c.facilitatorIds.includes(personId))) {
			return 'Facilitators are organizers. Remove them from their cohort first.';
		}
		// Organizers get card access: promotion opens a request, demotion ends it.
		const today = dayKey(now());
		const termFor = (from: Role) => termName((from === 'fellow' && role === 'member' ? memberTerm(today) : involvementTerm(today)).term);
		return {
			...d,
			people: d.people.map(p => (p.id === personId ? { ...p, role, roleSince: p.role === role ? p.roleSince : now().slice(0, 10), terms: p.role === role ? p.terms : withRole(p.terms, role, termFor(p.role)), card: organizer ? (p.card ?? 'requested') : undefined, titles: organizer ? p.titles : undefined } : p))
		};
	},

	/** Titles such as "Operations" are given by exec, to organizers only. Some carry access (see model.ts). */
	setTitles({ d, me }: Ctx, personId: string, titles: string[]): Out {
		if (!can(me.role, 'roles') || !Array.isArray(titles)) return;
		const kept = [...new Set(titles.map(title => text(title, 60)).filter(Boolean))].slice(0, 4);
		return { ...d, people: d.people.map(p => (p.id === personId && can(p.role, 'card') ? { ...p, titles: kept.length ? kept : undefined } : p)) };
	},

	/** Exec mark someone as no longer active, or active again. They stay in the directory either way. */
	setStanding({ d, me }: Ctx, personId: string, to: Standing): Out {
		if (!can(me.role, 'roles') || personId === me.id) return;
		return { ...d, people: d.people.map(p => (p.id === personId ? { ...p, active: to === 'inactive' ? false : undefined, alum: to === 'alum' ? true : undefined } : p)) };
	},

	requestCard({ d, me }: Ctx): Out {
		if (!can(me.role, 'card') || me.card) return;
		return { ...d, people: d.people.map(p => (p.id === me.id ? { ...p, card: 'requested' } : p)) };
	},

	setCard({ d, me }: Ctx, personId: string, card: CardStatus): Out {
		if (!can(me.role, 'approvals') || !has(CARD, card)) return;
		return { ...d, people: d.people.map(p => (p.id === personId && can(p.role, 'card') ? { ...p, card } : p)) };
	},

	updateProfile({ d, me }: Ctx, patch: Pick<Person, 'name' | 'year' | 'course'> & { gradYear?: number | null; gradTerm?: 'December' | null; phone?: string; interests?: string[]; channelsOff?: Contact[]; bio?: string; dietary?: string; contactEmail?: string; inviteEmail?: string }): Out {
		const name = text(patch?.name, 80);
		if (!name) return;
		// Year and course come from fixed lists; anything else is ignored and the old value kept.
		const courses = text(patch.course, 80).split(', ').filter(code => Object.hasOwn(COURSES, code));
		const year = YEARS.includes(text(patch.year, 40)) ? text(patch.year, 40) : me.year;
		// Only an undergraduate has a graduation year beside their class; within a few years of it, or it is the class year.
		const klass = Number(classOf(year));
		const grad = Number(patch.gradYear === undefined ? me.gradYear : patch.gradYear);
		const next = {
			name, year, gradYear: !klass ? undefined : Number.isInteger(grad) && Math.abs(grad - klass) <= 2 ? grad : klass,
			gradTerm: !klass ? undefined : (patch.gradTerm === undefined ? me.gradTerm : patch.gradTerm) === 'December' ? 'December' as const : null,
			course: patch.course === me.course ? me.course : courses.join(', '),
			phone: patch.phone === undefined ? me.phone : text(patch.phone, 24).replace(/[^0-9+() -]/g, '') || undefined,
			channelsOff: channelsOff(patch.channelsOff, me.channelsOff),
			bio: patch.bio === undefined ? me.bio : text(typeof patch.bio === 'string' ? oneLine(patch.bio) : '', 500) || undefined,
			interests: patch.interests === undefined ? me.interests : topicsIn(patch.interests),
			dietary: patch.dietary === undefined ? me.dietary : text(patch.dietary, 200) || undefined,
			contactEmail: patch.contactEmail === undefined ? me.contactEmail : address(patch.contactEmail),
			inviteEmail: patch.inviteEmail === undefined ? me.inviteEmail : address(patch.inviteEmail)
		};
		return { ...d, people: d.people.map(p => (p.id === me.id ? { ...p, ...next } : p)) };
	},

	toggleRsvp({ d, me }: Ctx, eventId: string): Out {
		if (!text(eventId, 200)) return;
		return { ...d, rsvps: { ...d.rsvps, [eventId]: toggle(d.rsvps[eventId], me.id) } };
	},

	/**
	 * Add an event, or with `draft.id` change one. Anyone on a project adds events for it, and
	 * any active member adds a member meeting;
	 * whoever added it, people on its project and exec change it. Sections that survive an
	 * edit keep their sign-ups.
	 */
	saveEvent({ d, me, uid }: Ctx, draft: {
		id?: string; title: string; projectId: string; kind?: string; start: string; end?: string; location?: string; description?: string;
		audience?: string; url?: string; sections?: { id?: string; name: string; place?: string; room?: string; capacity?: number | null }[];
		readings?: { title: string; url?: string }[]; invite?: boolean; topics?: string[];
	}): Out {
		const old = draft?.id ? d.events.find(event => event.id === draft.id) : undefined;
		// Organizers and exec can also add an event for all members, in place of one project.
		const allowed = (id?: string) => (id === ALL_MEMBERS ? addsForAll(me) : eventProjects(d, me).some(p => p.id === id));
		// Someone with no project to add for may still add a member meeting. Theirs stays one: no other kind, no invitations.
		const runs = allowed(draft?.projectId) || (!!old && allowed(old.projectId));
		if (draft?.id ? !old || !canEditEvent(d, me, old) : !runs && !(draft?.kind === 'meeting' && seesMeetings(me))) return;
		const title = text(draft.title, 120);
		const start = Number.isNaN(Date.parse(draft.start)) ? '' : new Date(draft.start).toISOString();
		const end = draft.end && !Number.isNaN(Date.parse(draft.end)) ? new Date(draft.end).toISOString() : undefined;
		if (!title || !start) return 'An event needs a name and a start time.';
		if (end && end <= start) return 'The event has to end after it starts.';
		const url = text(draft.url, 500);
		if (url && !/^https:\/\/[^\s]+$/.test(url)) return 'The RSVP link has to start with https://';
		const sections = (Array.isArray(draft.sections) ? draft.sections : []).slice(0, 12).flatMap(item => {
			const name = text(item?.name, 60);
			const capacity = Math.floor(Number(item?.capacity));
			return !name ? [] : [{
				id: old?.sections?.some(section => section.id === item.id) ? item.id! : uid(), name,
				place: item.place === 'campus' ? 'campus' as const : 'office' as const,
				room: item.place === 'campus' ? text(item.room, 80) || undefined : undefined,
				capacity: capacity > 0 && capacity <= 500 ? capacity : undefined
			}];
		});
		const readings = (Array.isArray(draft.readings) ? draft.readings : []).slice(0, 20).flatMap(item => {
			const name = text(item?.title, 200);
			const link = text(item?.url, 500);
			return name ? [{ title: name, url: /^https?:\/\/\S+$/.test(link) ? link : undefined }] : [];
		});
		const kind = !runs ? old?.kind ?? 'meeting' : isKind(draft.kind) ? draft.kind : old?.kind ?? 'other';
		// One already on the schedule without a reading can still be changed.
		if (kind === 'meeting' && !readings.length && !(old?.kind === 'meeting' && !old.readings?.length)) return 'A member meeting needs a reading.';
		const invite = runs ? draft.invite === true : !!old?.invite;
		const topics = kind === 'meeting' ? topicsIn(draft.topics) : [];
		const event: PortalEvent = {
			id: old?.id ?? uid(), title, start, end, source: 'portal',
			location: text(draft.location, 120) || undefined, description: text(draft.description, 2000) || undefined,
			// Member meetings are for members only, whatever the draft says.
			audience: kind === 'meeting' ? 'members' : (['everyone', 'fellows', 'members', 'organizers', 'exec'] as const).find(value => value === draft.audience) ?? old?.audience ?? 'members',
			// The page the portal made on Luma stays the meeting's own, even when the form was opened before it was there.
			url: (old?.lumaId ? old.url : url) || undefined, lumaId: old?.lumaId, kind,
			// An event stays with a project its editor is on; otherwise it keeps the one it had.
			projectId: allowed(draft.projectId) ? draft.projectId : old ? old.projectId : meetingProject(d, me)?.id,
			createdBy: old?.createdBy ?? me.id,
			sections: sections.length ? sections : undefined,
			signups: sections.length ? (old?.signups ?? []).filter(item => sections.some(section => section.id === item.sectionId)) : undefined,
			topics: topics.length ? topics : undefined,
			readings: readings.length ? readings : undefined,
			invite: invite || undefined,
			sequence: old?.invite || invite ? (old?.sequence ?? -1) + 1 : undefined
		};
		return { ...d, events: old ? d.events.map(item => (item.id === old.id ? event : item)) : [...d.events, event] };
	},

	removeEvent({ d, me }: Ctx, eventId: string): Out {
		const event = d.events.find(item => item.id === eventId);
		if (!event || !canEditEvent(d, me, event)) return;
		const { [eventId]: _going, ...rsvps } = d.rsvps;
		return { ...d, events: d.events.filter(item => item.id !== eventId), rsvps };
	},

	/** Register for one section of a meeting, move to another, or (with no section) drop out. A full section puts you on its waiting list. */
	registerSection({ d, me, now }: Ctx, eventId: string, sectionId: string | null): Out {
		const event = d.events.find(item => item.id === eventId);
		if (!event?.sections?.length || !canSee(event.kind === 'meeting' ? 'members' : event.audience, me.role) || (event.end ?? event.start) < now()) return;
		if (sectionId !== null && !event.sections.some(section => section.id === sectionId)) return;
		const others = (event.signups ?? []).filter(item => item.personId !== me.id);
		const signups = sectionId === null ? others : [...others, { personId: me.id, sectionId, at: now() }];
		return { ...d, events: d.events.map(item => (item.id === eventId ? { ...item, signups } : item)) };
	},

	/** Check someone in to an event, by their QR code or their name. Doing it twice changes nothing. Organizers check
	 * people in to any event; people on an event's project to that event. */
	checkIn({ d, me }: Ctx, eventId: string, personId: string): Out {
		if (!text(eventId, 200) || !d.people.some(p => p.id === personId) || !runsCheckin(d, me, eventId)) return;
		if ((d.checkins[eventId] ?? []).includes(personId)) return;
		const away = absentKey(eventId);
		return { ...d, checkins: { ...d.checkins, [eventId]: [...(d.checkins[eventId] ?? []), personId], [away]: (d.checkins[away] ?? []).filter(id => id !== personId) } };
	},

	/** Mark someone present or absent at an event by hand, or clear the mark (null). */
	markEvent({ d, me }: Ctx, eventId: string, personId: string, status: 'present' | 'absent' | null): Out {
		if (!text(eventId, 200) || !d.people.some(p => p.id === personId) || !runsCheckin(d, me, eventId)) return;
		if (status !== null && status !== 'present' && status !== 'absent') return;
		const away = absentKey(eventId);
		const without = (list: string[] = []) => list.filter(id => id !== personId);
		return { ...d, checkins: {
			...d.checkins,
			[eventId]: status === 'present' ? [...without(d.checkins[eventId]), personId] : without(d.checkins[eventId]),
			[away]: status === 'absent' ? [...without(d.checkins[away]), personId] : without(d.checkins[away])
		} };
	},

	toggleCheckin({ d, me }: Ctx, eventId: string, personId: string): Out {
		if (!runsCheckin(d, me, eventId) || !text(eventId, 200) || !d.people.some(p => p.id === personId)) return;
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
				// A downvote that would take the comment below the floor is not counted.
				return value === -1 && scoreOf({ ...c, votes }) < SCORE_FLOOR ? c : { ...c, votes };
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

	addPost({ d, me, uid, now }: Ctx, title: string, body: string, url?: string | null, published?: string | null): Out {
		if (!can(me.role, 'post') || !text(title, 200)) return;
		const paragraphs = postParagraphs(body);
		if (!paragraphs.length) return;
		const source = postSource(url, published, now());
		// An article already on the forum keeps its one discussion: the form leads to that post instead.
		if (originalPost(d.posts, source?.url)) return;
		// A post that passes on a link is credited to where it came from, not to whoever shared it.
		return { ...d, posts: [{ id: uid(), title: text(title, 200), authorId: me.id, createdAt: now(), source, byline: source?.label, paragraphs }, ...d.posts] };
	},

	/** Whoever posted it, and exec. */
	editPost({ d, me, now }: Ctx, postId: string, title: string, body: string, url?: string | null, published?: string | null): Out {
		const post = d.posts.find(p => p.id === postId);
		if (!post || !editsPost(post, me) || !text(title, 200)) return;
		const paragraphs = postParagraphs(body);
		if (!paragraphs.length) return;
		const link = postSource(url, published, now());
		// The same link keeps its label and byline, which may have been written by hand.
		const same = link?.url === post.source?.url;
		const source = same && post.source ? { ...post.source, ...(link?.date ? { date: link.date } : {}) } : link;
		// Highlights follow the words they mark; one whose words are gone goes with them.
		const annotations = d.annotations.flatMap(a => {
			if (a.postId !== postId) return [a];
			const old = post.paragraphs[a.para];
			if (old === undefined) return [];
			if (paragraphs[a.para] === old) return [a];
			const moved = paragraphs.indexOf(old);
			if (moved >= 0) return [{ ...a, para: moved }];
			const quote = old.slice(a.start, a.end);
			const para = paragraphs.findIndex(p => p.includes(quote));
			if (para < 0) return [];
			const start = paragraphs[para].indexOf(quote);
			return [{ ...a, para, start, end: start + quote.length }];
		});
		return { ...d, annotations, posts: d.posts.map(p => (p.id === postId ? { ...p, title: text(title, 200), source, byline: same ? p.byline : source?.label, paragraphs } : p)) };
	},

	/** A probability of yes or, for a number or date, a best guess with the low and high end of a range around it. */
	placeForecast({ d, me, now }: Ctx, questionId: string, p: number, low?: number, high?: number): Out {
		const question = d.questions.find(q => q.id === questionId);
		if (!question || settled(question) || typeof p !== 'number' || !Number.isFinite(p)) return;
		// Forecasts lock when the question closes, so nobody scores on what is already known.
		if (Date.parse(question.closes) < Date.parse(now())) return 'This question has closed.';
		const ask = question.ask;
		if (ask && ![low, high].every(value => typeof value === 'number' && Number.isFinite(value))) return;
		const inside = (value: number) => Math.min(ask!.max, Math.max(ask!.min, value));
		const said = ask ? { p: inside(p), low: inside(Math.min(low!, p)), high: inside(Math.max(high!, p)) } : { p: Math.min(0.99, Math.max(0.01, p)) };
		return {
			...d,
			forecasts: [
				...d.forecasts.filter(f => !(f.questionId === questionId && f.personId === me.id)),
				{ questionId, personId: me.id, ...said, at: now() }
			]
		};
	},

	/** Members add questions. The resolution line has to say what would make it yes, so it can be settled without argument. */
	askQuestion({ d, me, uid, now }: Ctx, question: { title: string; detail: string; closes: string; topic: Question['topic'] }): Out {
		if (!can(me.role, 'jobs')) return;
		const title = text(question?.title, 200), detail = text(question?.detail, 1000);
		if (title.length < 10) return 'Write the question out in full.';
		if (detail.length < 10) return 'Say how it resolves: what would make it yes, and where that is checked.';
		if (typeof question.closes !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(question.closes)) return 'Pick the day forecasting closes.';
		const closes = `${question.closes}T23:59:00-05:00`;
		if (Date.parse(closes) < Date.parse(now())) return 'The closing day has to be in the future.';
		return { ...d, questions: [...d.questions, { id: uid(), title, detail, topic: question.topic === 'MAIA' ? 'MAIA' : 'AI', closes, at: now(), authorId: me.id }] };
	},

	/** Whoever asked a question can take it back until someone else has forecast on it; exec can remove any open one. */
	removeQuestion({ d, me }: Ctx, questionId: string): Out {
		const question = d.questions.find(q => q.id === questionId);
		if (!question || settled(question)) return;
		const others = d.forecasts.some(f => f.questionId === questionId && f.personId !== me.id);
		if (!can(me.role, 'resolve') && (question.authorId !== me.id || others)) return;
		return { ...d, questions: d.questions.filter(q => q.id !== questionId), forecasts: d.forecasts.filter(f => f.questionId !== questionId) };
	},

	/** Yes or no, or what a number or date question came to. `null` takes the answer back. */
	resolveQuestion({ d, me, now }: Ctx, questionId: string, result: boolean | number | null): Out {
		const question = d.questions.find(q => q.id === questionId);
		if (!can(me.role, 'resolve') || !question) return;
		const { outcome: _outcome, answer: _answer, resolvedAt: _resolvedAt, ...open } = question;
		let next: Question = open;
		if (question.ask && typeof result === 'number' && Number.isFinite(result)) next = { ...open, answer: result, resolvedAt: now().slice(0, 10) };
		else if (!question.ask && typeof result === 'boolean') next = { ...open, outcome: result, resolvedAt: now().slice(0, 10) };
		else if (result !== null) return;
		return { ...d, questions: d.questions.map(q => (q.id === questionId ? next : q)) };
	},

	/** Anyone poses a poll, to an audience they are in themselves: a question, two to six answers, and optionally the day it closes. */
	askPoll({ d, me, uid, now }: Ctx, poll: { title: string; detail?: string; options: string[]; audience: PollAudience; closes?: string }): Out {
		const title = text(poll?.title, 200), detail = text(poll?.detail, 1000);
		if (title.length < 10) return 'Write the question out in full.';
		const options = [...new Set((Array.isArray(poll.options) ? poll.options : []).map(option => text(option, 80)).filter(Boolean))];
		if (options.length < 2) return 'Give at least two different answers to pick from.';
		if (options.length > 6) return 'Six answers at most.';
		if (!AUDIENCES.some(a => a.value === poll.audience) || !inAudience(poll.audience, me)) return 'Pick who can respond.';
		let closes: string | undefined;
		if (poll.closes) {
			if (typeof poll.closes !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(poll.closes)) return 'Pick the day it closes.';
			closes = `${poll.closes}T23:59:00-05:00`;
			if (Date.parse(closes) < Date.parse(now())) return 'The closing day has to be in the future.';
		}
		return { ...d, polls: [{ id: uid(), title, detail: detail || undefined, options, audience: poll.audience, authorId: me.id, at: now(), closes, votes: {} }, ...d.polls] };
	},

	/** Thank someone for their work, in a sentence or more. Their name always goes with it. A page opened
	 * before that was so could still ask for no name (`named` false): that is refused, never sent with the name. */
	thank({ d, me, uid, now }: Ctx, toId: string, words: string, named?: boolean): Out {
		const to = d.people.find(p => p.id === toId);
		if (!to || to.id === me.id) return 'Pick who to thank.';
		if (named === false) return 'Appreciation now always includes your name. Reload the page to send it.';
		const said = text(words, 600);
		if (said.length < 3) return 'Say what you are thanking them for.';
		return { ...d, thanks: [{ id: uid(), toId: to.id, fromId: me.id, text: said, named: true, at: now() }, ...d.thanks] };
	},

	/** One answer each, changeable while the poll is open. */
	votePoll({ d, me, now }: Ctx, pollId: string, option: number): Out {
		const poll = d.polls.find(p => p.id === pollId);
		if (!poll || !mayAnswer(poll, me) || !Number.isInteger(option) || option < 0 || option >= poll.options.length) return;
		if (!pollOpen(poll, now())) return 'This poll has closed.';
		return { ...d, polls: d.polls.map(p => (p.id === pollId ? { ...p, votes: { ...p.votes, [me.id]: option } } : p)) };
	},

	/** Whoever asked it, or exec, closes a poll. */
	closePoll({ d, me, now }: Ctx, pollId: string): Out {
		const poll = d.polls.find(p => p.id === pollId);
		if (!poll || poll.closedAt || (poll.authorId !== me.id && !can(me.role, 'resolve'))) return;
		return { ...d, polls: d.polls.map(p => (p.id === pollId ? { ...p, closedAt: now() } : p)) };
	},

	/** Whoever asked a poll can take it back until someone else has answered; exec can remove any. */
	removePoll({ d, me }: Ctx, pollId: string): Out {
		const poll = d.polls.find(p => p.id === pollId);
		if (!poll) return;
		const others = Object.keys(poll.votes).some(id => id !== me.id);
		if (!can(me.role, 'resolve') && (poll.authorId !== me.id || others)) return;
		return { ...d, polls: d.polls.filter(p => p.id !== pollId) };
	},

	submitWeeklyForm({ d, me, uid, now }: Ctx, form: Omit<WeeklyForm, 'id' | 'personId' | 'at'>): Out {
		const ratings = [form?.session, form?.readings, form?.facilitation];
		if (!me.cohortId || !whole(form.week) || !ratings.every(n => whole(n) && n >= 1 && n <= 7)) return;
		const mine: WeeklyForm = {
			id: uid(), personId: me.id, week: form.week, cohortId: me.cohortId,
			session: form.session, readings: form.readings, facilitation: form.facilitation,
			takeaway: text(form.takeaway), improve: text(form.improve), vibes: text(form.vibes) || undefined, at: now().slice(0, 10)
		};
		return { ...d, forms: [...d.forms.filter(f => !(f.personId === me.id && f.week === form.week)), mine] };
	},

	/** `checkedIn` when it comes from the Check in dialog at the session (a scanned code or a name picked
	 * there): the time is kept, for timeliness. A mark changed by hand later keeps an earlier check-in time. */
	setRegister({ d, me, now }: Ctx, personId: string, week: number, status: RegisterStatus | null, checkedIn = false): Out {
		if (!can(me.role, 'register') || !whole(week) || !d.people.some(p => p.id === personId)) return;
		if (status && !['present', 'absent', 'makeup', 'excused'].includes(status)) return;
		const earlier = d.register.find(r => r.personId === personId && r.week === week);
		const came = status === 'present' || status === 'makeup';
		const at = came ? (checkedIn === true ? earlier?.at ?? now() : earlier?.at) : undefined;
		return {
			...d,
			register: [
				...d.register.filter(r => !(r.personId === personId && r.week === week)),
				...(status ? [{ personId, week, status, by: me.id, ...(at ? { at } : {}) }] : [])
			]
		};
	},

	/** A fellow says they will attend another cohort's session for one week. Nobody has to approve it. */
	requestMakeup({ d, me, uid, now }: Ctx, request: { week: number; to: string }): Out {
		if (!me.cohortId || !whole(request?.week) || request.to === me.cohortId || !d.cohorts.some(c => c.id === request.to)) return;
		const mine = (s: Database['switches'][number]) => s.personId === me.id && s.kind === 'makeup' && s.week === request.week;
		return {
			...d,
			switches: [
				{ id: uid(), personId: me.id, kind: 'makeup', week: request.week, from: me.cohortId, to: request.to, reason: '', status: 'approved', at: now().slice(0, 10) },
				...d.switches.filter(s => !mine(s))
			]
		};
	},

	/** Take back a make-up, so the fellow is expected in their own cohort again. */
	cancelMakeup({ d, me }: Ctx, week: number): Out {
		return { ...d, switches: d.switches.filter(s => !(s.personId === me.id && s.kind === 'makeup' && s.week === week)) };
	},

	reviewSwitch({ d, me }: Ctx, id: string, approve: boolean): Out {
		if (!directsAisf(d, me)) return;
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
		if (!directsAisf(d, me)) return;
		if (decision && !(DECISIONS as readonly string[]).includes(decision)) return;
		return { ...d, applications: d.applications.map(a => (a.id === applicationId ? { ...a, decision: decision ?? undefined } : a)) };
	},

	applyForMembership({ d, me, uid, now }: Ctx, why: string): Out {
		if (me.role !== 'fellow' || !text(why) || d.membership.some(m => m.personId === me.id && m.status === 'pending')) return;
		return {
			...d,
			membership: [{
				id: uid(), personId: me.id, name: me.name, email: me.email, status: 'pending', at: now().slice(0, 10), reviews: [],
				answers: [{ label: 'What do you want to work on or learn as a member?', text: text(why) }]
			}, ...d.membership]
		};
	},

	reviewMembership({ d, me, now }: Ctx, id: string, approve: boolean): Out {
		if (!can(me.role, 'approvals')) return;
		const application = d.membership.find(m => m.id === id);
		if (!application) return;
		return {
			...d,
			membership: d.membership.map(m => (m.id === id ? { ...m, status: approve ? 'approved' : 'declined' } : m)),
			// Approval promotes a fellow to member; their cohort assignment is kept.
			people: approve ? d.people.map(p => (p.id === application.personId && p.role === 'fellow' ? { ...p, role: 'member', terms: withRole(p.terms, 'member', termName(memberTerm(dayKey(now())).term)) } : p)) : d.people
		};
	},

	/** An exec member's stance on a membership application. Facilitators give context instead (giveContext).
	 * An empty stance takes theirs back. It is marked as not yet in the Airtable table; the server writes it there and takes the mark off (sync.ts). */
	weighIn({ d, me, now }: Ctx, id: string, stance: Stance | '', note?: string | null, scores?: Record<string, unknown> | null): Out {
		const application = d.membership.find(m => m.id === id);
		if (!application || (stance && !(STANCES as readonly string[]).includes(stance))) return;
		if (!can(me.role, 'approvals')) return;
		const others = application.reviews.filter(r => r.by !== me.id);
		const withdrawn = (application.airtable?.withdrawn ?? []).filter(w => w.by !== me.id);
		const settled = (m: typeof application) => ({ ...d, membership: d.membership.map(item => (item.id === id ? settleDecision(settleStage(m), didAisf(d, m), !!fewSessions(d, m)) : item)) });
		if (!stance) {
			if (others.length === application.reviews.length) return;
			return settled({ ...application, reviews: others, airtable: { ...application.airtable, withdrawn: [...withdrawn, { by: me.id, note: text(note, 2000) || undefined, pending: true }] } });
		}
		// Without any sent, the ones given before stay.
		const given = scores ? Object.fromEntries(Object.keys(EXEC_AXES).flatMap(axis => {
			const value = Number(scores[axis]);
			return whole(value) && value >= 1 && value <= MAX_SCORE ? [[axis, value]] : [];
		})) : application.reviews.find(r => r.by === me.id)?.scores ?? {};
		const review = { by: me.id, stance, note: text(note, 2000) || undefined, ...(Object.keys(given).length ? { scores: given } : {}), at: now().slice(0, 10), pending: true as const };
		return settled({ ...application, reviews: [...others, review], ...(application.airtable ? { airtable: { ...application.airtable, withdrawn: withdrawn.length ? withdrawn : undefined } } : {}) });
	},

	/** An exec member's decision on a membership application, or none. Like a review it is marked as not yet in
	 * the table, and the server writes it to the row's Decision column (sync.ts). It sends no email. It stays as picked, unless it is the one the
	 * ratings give (decisionRule.ts): then it goes on following them. */
	decideMembership({ d, me }: Ctx, id: string, decision?: string | null): Out {
		if (!can(me.role, 'approvals')) return;
		const application = d.membership.find(m => m.id === id);
		const value = decision ? String(decision) : '';
		if (!application || (value && !(FINAL_DECISIONS as readonly string[]).includes(value))) return;
		const airtable = { ...application.airtable, final: value || undefined, finalAuto: (value || undefined) === ownDecision(application, didAisf(d, application), !!fewSessions(d, application)), finalPending: true as const };
		return { ...d, membership: d.membership.map(m => (m.id === id ? { ...m, airtable } : m)) };
	},

	/** An exec member's review status for a membership application (REVIEW_STAGES). Written to the row's Review
	 * status column like a decision. */
	stageMembership({ d, me }: Ctx, id: string, stage: string): Out {
		if (!can(me.role, 'approvals')) return;
		const application = d.membership.find(m => m.id === id);
		if (!application || !(REVIEW_STAGES as readonly string[]).includes(stage)) return;
		return { ...d, membership: d.membership.map(m => (m.id === id ? settleDecision(pickStage(m, stage), didAisf(d, m), !!fewSessions(d, m)) : m)) };
	},

	/** Where a facilitator puts every one of their own fellows on one axis (ranking.ts). Feedback they already gave on a
	 * fellow still awaiting a decision takes the new standing. */
	rankFellows({ d, me, now }: Ctx, axis: string, given: Record<string, unknown>): Out {
		const fellows = ownFellows(d, me.id).map(p => p.id);
		if (!has(CONTEXT_AXES, axis) || !fellows.length || !given || typeof given !== 'object') return;
		if (!fits(fellows, given)) return 'Your fellows have changed since you opened this page. Reload it and rank them again';
		const at = now().slice(0, 10);
		const ranking = { by: me.id, term: TERM.label, ranks: { ...rankingOf(d, me.id)?.ranks, [axis]: given }, at };
		return {
			...d,
			rankings: [...(d.rankings ?? []).filter(r => !(r.by === me.id && r.term === TERM.label)), ranking],
			membership: d.membership.map(m => {
				const standing = m.status === 'pending' && m.personId ? given[m.personId] : undefined;
				if (!standing || !m.context?.some(c => c.by === me.id && c.ratings[axis as ContextAxis] !== standing)) return m;
				// Feedback entered in Airtable becomes the portal's own, so the table takes the new standing and does not undo it.
				return { ...m, context: m.context.map(c => (c.by === me.id ? { by: c.by, ratings: { ...c.ratings, [axis]: standing }, note: c.note, at: c.at } : c)) };
			})
		};
	},

	/** A facilitator's read of one of their own fellows who has applied: a note, with where the fellow stands in their
	 * ranking, which comes first. A fellow who never came to a session is not ranked. It is context for exec, not a decision. */
	giveContext({ d, me, now }: Ctx, id: string, note?: string | null): Out {
		const application = d.membership.find(m => m.id === id);
		const personId = application?.personId;
		const cohortId = d.people.find(p => p.id === personId)?.cohortId;
		if (!application || !personId || !cohortId || !d.cohorts.find(c => c.id === cohortId)?.facilitatorIds.includes(me.id)) return;
		if (toRank(d, me.id).length) return 'Rank your fellows first';
		const ratings = standingsOf(rankingOf(d, me.id), personId);
		if (!Object.keys(ratings).length && !text(note, 2000)) return;
		const entry = { by: me.id, ratings, note: text(note, 2000) || undefined, at: now().slice(0, 10) };
		return { ...d, membership: d.membership.map(m => (m.id === id ? { ...m, context: [...(m.context ?? []).filter(c => c.by !== me.id), entry] } : m)) };
	},

	/** A director's own stance on an AISF application, beside the final decision. An empty stance takes it back. */
	rateApplication({ d, me }: Ctx, applicationId: string, stance?: string | null): Out {
		if (!directsAisf(d, me)) return;
		const value = text(stance, 40);
		return {
			...d,
			applications: d.applications.map(a => {
				if (a.id !== applicationId) return a;
				const rest = (a.detail?.reviews ?? []).filter(review => review.by !== me.id);
				return { ...a, detail: { ...(a.detail ?? { answers: [] }), reviews: value ? [...rest, { by: me.id, stance: value, portal: true }] : rest } };
			})
		};
	},

	/** Facilitators mark the fellows who stood out in a week's session. */
	toggleStandout({ d, me }: Ctx, personId: string, week: number): Out {
		if (!can(me.role, 'register') || !whole(week) || !d.people.some(p => p.id === personId)) return;
		const marked = d.standouts.some(s => s.personId === personId && s.week === week);
		return {
			...d,
			standouts: marked ? d.standouts.filter(s => !(s.personId === personId && s.week === week)) : [...d.standouts, { personId, week, by: me.id }]
		};
	},

	/** A facilitator says they cannot make one of their cohort's sessions, or that they can after all. */
	setAway({ d, me }: Ctx, cohortId: string, week: number, away: boolean): Out {
		const cohort = d.cohorts.find(c => c.id === cohortId);
		if (!cohort?.facilitatorIds.includes(me.id) || !whole(week)) return;
		const rest = (cohort.away ?? []).filter(item => !(item.week === week && item.personId === me.id));
		return { ...d, cohorts: d.cohorts.map(c => (c.id === cohortId ? { ...c, away: away ? [...rest, { week, personId: me.id }] : rest } : c)) };
	},

	/** A facilitator says whether they can run one of their cohort's sessions: yes, no, or (null) not answered. */
	answerSession({ d, me }: Ctx, cohortId: string, week: number, value: 'yes' | 'no' | null): Out {
		const cohort = d.cohorts.find(c => c.id === cohortId);
		if (!cohort?.facilitatorIds.includes(me.id) || !whole(week) || !['yes', 'no', null].includes(value)) return;
		const mine = (item: { week: number; personId: string }) => item.week === week && item.personId === me.id;
		// Saying no again keeps a request for cover already made.
		const was = (cohort.away ?? []).find(mine);
		const away = [...(cohort.away ?? []).filter(item => !mine(item)), ...(value === 'no' ? [{ week, personId: me.id, ...(was?.cover ? { cover: true } : {}) }] : [])];
		const confirmed = [...(cohort.confirmed ?? []).filter(item => !mine(item)), ...(value === 'yes' ? [{ week, personId: me.id }] : [])];
		return { ...d, cohorts: d.cohorts.map(c => (c.id === cohortId ? { ...c, away, confirmed } : c)) };
	},

	/** A facilitator asks for someone to cover their session, which also says they can't make it; or takes the request back
	 * (they stay marked as not making it). */
	requestCover({ d, me }: Ctx, cohortId: string, week: number, on: boolean): Out {
		const cohort = d.cohorts.find(c => c.id === cohortId);
		if (!cohort?.facilitatorIds.includes(me.id) || !whole(week) || typeof on !== 'boolean') return;
		const mine = (item: { week: number; personId: string }) => item.week === week && item.personId === me.id;
		const away = [...(cohort.away ?? []).filter(item => !mine(item)), { week, personId: me.id, ...(on ? { cover: true } : {}) }];
		const confirmed = (cohort.confirmed ?? []).filter(item => !mine(item));
		return { ...d, cohorts: d.cohorts.map(c => (c.id === cohortId ? { ...c, away, confirmed } : c)) };
	},

	/** A facilitator from another cohort joins a week's session to cover it, or steps back. */
	coverSession({ d, me }: Ctx, cohortId: string, week: number, cover: boolean): Out {
		const cohort = d.cohorts.find(c => c.id === cohortId);
		const facilitates = directsAisf(d, me) || d.cohorts.some(c => c.facilitatorIds.includes(me.id));
		if (!cohort || !facilitates || cohort.facilitatorIds.includes(me.id) || !whole(week)) return;
		const rest = (cohort.covers ?? []).filter(item => !(item.week === week && item.personId === me.id));
		// Cover that was asked for is taken once: a second offer is told who has it.
		const asked = (cohort.away ?? []).filter(item => item.week === week && item.cover).length;
		const taken = rest.filter(item => item.week === week);
		if (cover && asked && taken.length >= asked) return `${d.people.find(p => p.id === taken[0].personId)?.name ?? 'Someone'} is already covering this session.`;
		return { ...d, cohorts: d.cohorts.map(c => (c.id === cohortId ? { ...c, covers: cover ? [...rest, { week, personId: me.id }] : rest } : c)) };
	},

	/** What the facilitator wants to say about a fellow they marked as standing out. */
	noteStandout({ d, me }: Ctx, personId: string, week: number, note: string): Out {
		if (!can(me.role, 'register') || !d.standouts.some(s => s.personId === personId && s.week === week)) return;
		return { ...d, standouts: d.standouts.map(s => (s.personId === personId && s.week === week ? { ...s, note: text(note, 1000) || undefined } : s)) };
	},

	/** When and where you can meet, and whether you would come to a group dinner. The weekly matching uses it. */
	setAvailability({ d, me }: Ctx, mine: { free?: string[]; dinners?: boolean }): Out {
		// Only well-formed slots are kept: a day, a half-hour between 8 am and 10 pm, and a place.
		const free = Array.isArray(mine?.free) ? encode(week(mine.free.filter(entry => typeof entry === 'string').slice(0, 400))) : me.free;
		const next = {
			free: free?.length ? free : undefined,
			dinners: typeof mine.dinners === 'boolean' ? mine.dinners || undefined : me.dinners
		};
		return { ...d, people: d.people.map(p => (p.id === me.id ? { ...p, ...next } : p)) };
	},

	/** Opt in or out of being paired with someone at random each week. */
	setPairUp({ d, me }: Ctx, on: boolean): Out {
		return { ...d, people: d.people.map(p => (p.id === me.id ? { ...p, pairUp: on === true || undefined } : p)) };
	},

	/** Big/Little: say whether you would like a Big, and whether you will take a Little. */
	setBigLittle({ d, me }: Ctx, wants: { wantsBig?: boolean; canBig?: boolean }): Out {
		const next = { wantsBig: wants?.wantsBig === true || undefined, canBig: wants?.canBig === true || undefined };
		return { ...d, people: d.people.map(p => (p.id === me.id ? { ...p, ...next } : p)) };
	},

	/** Exec gives someone a Big, or takes it away with null. */
	assignBig({ d, me }: Ctx, littleId: string, bigId: string | null): Out {
		if (!can(me.role, 'pairing') || littleId === bigId || (bigId && !d.people.some(p => p.id === bigId))) return;
		// Nobody can be the Big of their own Big.
		if (bigId && d.people.find(p => p.id === bigId)?.bigId === littleId) return 'They are already each other’s Big and Little the other way round.';
		return { ...d, people: d.people.map(p => (p.id === littleId ? { ...p, bigId: bigId ?? undefined, wantsBig: bigId ? undefined : p.wantsBig } : p)) };
	},

	/** Exec matches everyone waiting for a Big, spreading Littles evenly over the people who offered. */
	matchBigs({ d, me }: Ctx): Out {
		if (!can(me.role, 'pairing')) return;
		const load = new Map(d.people.filter(p => p.canBig).map(p => [p.id, d.people.filter(l => l.bigId === p.id).length]));
		if (!load.size) return 'Nobody has offered to be a Big yet.';
		const next = d.people.map(p => {
			if (!p.wantsBig || p.bigId) return p;
			const [bigId] = [...load].filter(([id]) => id !== p.id && d.people.find(b => b.id === id)?.bigId !== p.id).sort((a, b) => a[1] - b[1] || Math.random() - 0.5)[0] ?? [];
			if (!bigId) return p;
			load.set(bigId, load.get(bigId)! + 1);
			return { ...p, bigId, wantsBig: undefined };
		});
		return { ...d, people: next };
	},

	/** Anyone who can see projects may propose one; an exec approves it. Exec proposals start active. */
	proposeProject({ d, me, uid, now }: Ctx, draft: { name: string; summary: string }): Out {
		if (!can(me.role, 'projects') || !text(draft?.name, 80) || !text(draft.summary, 2000)) return;
		const project: Project = {
			id: uid(), name: text(draft.name, 80), summary: text(draft.summary, 2000), icon: iconFor(text(draft.name, 80), text(draft.summary, 2000)),
			status: can(me.role, 'approvals') ? 'active' : 'proposed',
			visibility: 'organizers', open: true,
			leadIds: [me.id], contributorIds: [], requestIds: [], inactiveIds: [], links: [],
			// Every project starts with one blank page to describe itself on.
			pages: [{ id: uid(), title: 'Overview', kind: 'notes', columns: [], rows: [] }],
			proposedBy: me.id, createdAt: now(), log: []
		};
		return { ...d, projects: [project, ...d.projects] };
	},

	reviewProject({ d, me }: Ctx, id: string, approve: boolean): Out {
		if (!can(me.role, 'approvals')) return;
		return { ...d, projects: d.projects.map(p => (p.id === id && p.status === 'proposed' ? { ...p, status: approve ? 'active' : 'declined' } : p)) };
	},

	/** Leads (and exec) edit a project's name, description and access, or mark it finished. */
	updateProject(ctx: Ctx, id: string, patch: Partial<Pick<Project, 'name' | 'summary' | 'status' | 'icon'>>): Out {
		return editProject(ctx, id, true, project => {
			const name = text(patch?.name, 80) || project.name;
			const summary = text(patch.summary, 2000) || project.summary;
			return {
				...project, name, summary,
				// A symbol the leads picked stays; one that was chosen from the name follows the name.
				icon: PROJECT_ICONS.includes(patch.icon ?? '') ? patch.icon! : project.icon === iconFor(project.name, project.summary) ? iconFor(name, summary) : project.icon,
				status: project.status !== 'proposed' && (patch.status === 'active' || patch.status === 'closed') ? patch.status : project.status
			};
		});
	},

	/** Name one of the project's leads as the person to go to about it. */
	setProjectContact(ctx: Ctx, id: string, personId: string): Out {
		return editProject(ctx, id, true, project => (project.leadIds.includes(personId) ? { ...project, contactId: personId } : project));
	},

	/** The project's Slack channel. Leads set it; left blank, it is dropped. */
	setProjectFacts(ctx: Ctx, id: string, facts: ProjectFacts): Out {
		const channel = text(facts?.slack, 90);
		if (channel && !slackName(channel)) return 'A Slack channel name has lower-case letters, numbers, hyphens and underscores, and no spaces.';
		if (text(facts?.slackId, 300) && !slackId(text(facts?.slackId, 300))) return 'Paste the channel’s link from Slack: open the channel, then Copy link.';
		const folder = text(facts?.drive, 300);
		if (folder && !driveFolder(folder)) return 'Paste the address of a Google Drive folder, the one that starts with https://drive.google.com/drive/folders/';
		const doc = text(facts?.doc, 300);
		if (doc && !googleDoc(doc)) return 'Paste the address of a Google Doc, the one that starts with https://docs.google.com/document/';
		const plan = text(facts?.plan, 300);
		if (plan && !googleDoc(plan)) return 'Paste the address of the Planning Doc, the one that starts with https://docs.google.com/document/';
		return editProject(ctx, id, true, project => {
			// The channel's link gives its id, which is what lets the name open the channel.
			const kept = { slack: slackName(channel), slackId: slackName(channel) ? slackId(text(facts?.slackId, 300)) : '', drive: folder, doc: googleDoc(doc), plan: googleDoc(plan), ran: facts?.ran === undefined ? project.facts?.ran ?? '' : text(facts.ran, 60) };
			const filled = Object.fromEntries(Object.entries(kept).filter(([, value]) => value));
			return { ...project, facts: Object.keys(filled).length ? filled : undefined };
		});
	},

	/** Mark yourself inactive on a project (no reminders), or active again. You stay on it. */
	setProjectActive({ d, me, uid, now }: Ctx, id: string, active: boolean): Out {
		const project = d.projects.find(p => p.id === id);
		if (!project || !onProject(project, me.id) || (active === false) === project.inactiveIds.includes(me.id)) return;
		const inactiveIds = project.inactiveIds.filter(item => item !== me.id);
		// The change is noted in the project's activity, with no hours.
		const status = active === false ? 'inactive' as const : 'active' as const;
		const today = now().slice(0, 10);
		// Back to active the same day they went inactive: the two cancel out, so the inactive note goes and nothing is added.
		const last = project.log.find(entry => entry.authorId === me.id && entry.status);
		if (status === 'active' && last?.status === 'inactive' && last.date === today && !last.id.startsWith('quiet-'))
			return { ...d, projects: d.projects.map(p => (p.id === id ? { ...p, inactiveIds, log: p.log.filter(entry => entry.id !== last.id) } : p)) };
		const note: LogEntry = { id: uid(), authorId: me.id, date: today, hours: 0, text: `marked themselves ${status}`, at: now(), status };
		return { ...d, projects: d.projects.map(p => (p.id === id ? { ...p, inactiveIds: active === false ? [...inactiveIds, me.id] : inactiveIds, log: [note, ...p.log] } : p)) };
	},

	/** Ask to join a project you can see, as active or inactive, or withdraw the request. Inactive: on the project, with no
	 * reminders. Its leads or exec answer; with no leads, exec. */
	askToJoin(ctx: Ctx, id: string, inactive?: boolean): Out {
		const { d, me } = ctx;
		const project = d.projects.find(p => p.id === id);
		if (!project || project.status !== 'active' || !canSeeProject(project, me) || onProject(project, me.id)) return;
		const asking = !project.requestIds.includes(me.id);
		const others = project.inactiveIds.filter(item => item !== me.id);
		return { ...d, projects: d.projects.map(p => (p.id === id ? { ...p, requestIds: toggle(p.requestIds, me.id), inactiveIds: asking && inactive === true ? [...others, me.id] : others } : p)) };
	},

	/** A lead lets someone who asked onto the project, or turns them down. */
	reviewJoin(ctx: Ctx, id: string, personId: string, accept: boolean): Out {
		return editProject(ctx, id, true, project => (!project.requestIds.includes(personId) ? project : {
			...project, requestIds: project.requestIds.filter(item => item !== personId),
			contributorIds: accept ? [...project.contributorIds, personId] : project.contributorIds,
			// Someone who asked to join as inactive stays marked so once they are on; turned down, the mark goes.
			inactiveIds: accept ? project.inactiveIds : project.inactiveIds.filter(item => item !== personId),
			log: accept ? [placed(ctx, personId, 'joined', 'joined as a contributor'), ...project.log] : project.log
		}));
	},

	/** A lead sets someone's place on the project: lead, contributor, or off it. A project left with no lead is
	 * allowed; it shows as a warning on the Checks tab (checks.ts). */
	setProjectRole(ctx: Ctx, id: string, personId: string, role: 'lead' | 'contributor' | null): Out {
		if (!ctx.d.people.some(p => p.id === personId) || (role !== 'lead' && role !== 'contributor' && role !== null)) return;
		return editProject(ctx, id, true, p => {
			// The change is noted in the project's activity; setting the place someone already has notes nothing.
			const was = p.leadIds.includes(personId) ? 'lead' : p.contributorIds.includes(personId) ? 'contributor' : null;
			const note = was === role ? undefined
				: !role ? placed(ctx, personId, 'left', 'was taken off the project')
				: !was ? placed(ctx, personId, 'joined', `joined as a ${role}`)
				: placed(ctx, personId, role, `became a ${role}`);
			return {
			...p, ...(role ? {} : withoutParts(p, personId)), requestIds: p.requestIds.filter(item => item !== personId), log: note ? [note, ...p.log] : p.log,
			inactiveIds: role ? p.inactiveIds : p.inactiveIds.filter(item => item !== personId),
			leadIds: role === 'lead' ? [...new Set([...p.leadIds, personId])] : p.leadIds.filter(item => item !== personId),
			contributorIds: role === 'contributor' ? [...new Set([...p.contributorIds, personId])] : p.contributorIds.filter(item => item !== personId)
			};
		});
	},

	/** A lead sets every role someone holds on a project that has roles: `lead`, and the ids of its other roles. With none of
	 * them they are a contributor. Someone not on the project yet is added. */
	setProjectParts(ctx: Ctx, id: string, personId: string, held: string[]): Out {
		if (!ctx.d.people.some(p => p.id === personId) || !Array.isArray(held)) return;
		return editProject(ctx, id, true, p => {
			if (!p.parts?.length) return p;
			const was = placesOf(p, personId);
			const lead = held.includes('lead');
			const others = (ids: string[]) => ids.filter(item => item !== personId);
			const next: Project = {
				...p, requestIds: others(p.requestIds),
				leadIds: !lead ? others(p.leadIds) : p.leadIds.includes(personId) ? p.leadIds : [...p.leadIds, personId],
				contributorIds: lead ? others(p.contributorIds) : p.contributorIds.includes(personId) ? p.contributorIds : [...p.contributorIds, personId],
				parts: p.parts.map(part => ({ ...part, personIds: !held.includes(part.id) ? others(part.personIds) : part.personIds.includes(personId) ? part.personIds : [...part.personIds, personId] }))
			};
			const now = placesOf(next, personId);
			if (now.join() === was.join()) return p;
			// Roles are ticked one at a time, so the day's changes to one person are one note.
			const words = lead ? 'became a lead' : next.parts!.some(part => held.includes(part.id)) ? `now has the role${now.length > 1 ? 's' : ''} ${now.join(' & ').toLowerCase()}` : 'is now a contributor';
			const today = ctx.now().slice(0, 10);
			const log = p.log.filter(entry => !(entry.authorId === personId && entry.date === today && entry.status && /^(now has the role|is now a contributor|became a lead)/.test(entry.text)));
			return { ...next, log: [placed(ctx, personId, was.length ? (lead ? 'lead' : 'contributor') : 'joined', words), ...log] };
		});
	},

	/** The Slack channel and Drive folder of one of a project's roles. Left blank, they are dropped. */
	setPartChannel(ctx: Ctx, id: string, partId: string, channel: { name: string; link: string; drive?: string }): Out {
		const link = text(channel?.link, 300);
		const name = slackName(text(channel?.name, 90));
		if (link && !slackId(link)) return 'Paste the channel’s link from Slack: open the channel, then Copy link.';
		if (link && !name) return 'Type the channel’s name as Slack shows it: lower-case letters, numbers, hyphens and underscores.';
		const drive = text(channel?.drive, 300);
		if (drive && !driveFolder(drive)) return 'Paste the address of a Google Drive folder, the one that starts with https://drive.google.com/drive/folders/';
		return editProject(ctx, id, true, project => ({
			...project, parts: project.parts?.map(part => (part.id !== partId ? part : { id: part.id, name: part.name, personIds: part.personIds, ...(link ? { slack: { name, id: slackId(link) } } : {}), ...(drive ? { drive } : {}) }))
		}));
	},

	leaveProject(ctx: Ctx, id: string): Out {
		const { d, me } = ctx;
		const project = d.projects.find(p => p.id === id);
		if (!project || !onProject(project, me.id)) return;
		return { ...d, projects: d.projects.map(p => (p.id === id ? { ...p, ...withoutParts(p, me.id), leadIds: p.leadIds.filter(i => i !== me.id), contributorIds: p.contributorIds.filter(i => i !== me.id), inactiveIds: p.inactiveIds.filter(i => i !== me.id), log: [placed(ctx, me.id, 'left', 'left the project'), ...p.log] } : p)) };
	},

	/** The logbook: what you did, when, and how many hours it took. Anyone on the project writes in it, unless
	 * the project logs automatically. */
	logUpdate(ctx: Ctx, id: string, entry: { date: string; hours: number; text: string }): Out {
		const { me, uid, now } = ctx;
		const kept = logged(entry, now());
		if (!kept || ctx.d.projects.some(project => project.id === id && automatic(project))) return;
		return editProject(ctx, id, false, project => (project.status !== 'active' ? project : {
			...project, log: [{ id: uid(), authorId: me.id, ...kept, at: now() }, ...project.log]
		}));
	},

	/** Change an entry's description, hours or date: your own logged work, or any entry on a project you lead
	 * (exec, any project). An automatic entry that is changed is kept in the logbook under its own id. */
	editLogEntry(ctx: Ctx, id: string, entryId: string, entry: { date: string; hours: number; text: string }): Out {
		const kept = logged(entry, ctx.now());
		if (!kept) return;
		return editProject(ctx, id, false, project => {
			const found = entryOf(ctx, project, entryId);
			if (!found || !editsEntry(project, ctx.me, found)) return project;
			const next = { ...found, ...kept };
			return { ...project, log: project.log.includes(found) ? project.log.map(item => (item === found ? next : item)) : [next, ...project.log] };
		});
	},

	/** Delete an entry: your own logged work, or any entry on a project you lead (exec, any project). An
	 * automatic entry is kept hidden rather than dropped, so the portal does not count it again. */
	removeLogEntry(ctx: Ctx, id: string, entryId: string): Out {
		return editProject(ctx, id, false, project => {
			const found = entryOf(ctx, project, entryId);
			if (!found || !editsEntry(project, ctx.me, found)) return project;
			const rest = project.log.filter(item => item !== found);
			return { ...project, log: entryId.startsWith('auto:') ? [{ ...found, hours: 0, text: '', hidden: true as const }, ...rest] : rest };
		});
	},

	/** Write the brief (pulse.ts) that is due, or change one already written. Anyone on the project and exec. `was` is the text the
	 * writer started from: if someone else saved another in the meantime, theirs is not written over. */
	savePulse(ctx: Ctx, id: string, due: string, words: string, was = ''): Out {
		const project = ctx.d.projects.find(p => p.id === id);
		const said = text(words, PULSE_LENGTH);
		if (!project || !due || !said || !canSeeProject(project, ctx.me) || !writesPulse(project, ctx.me)) return;
		const old = project.pulse?.find(item => item.due === due);
		if (!old && pulseNow(project, new Date(ctx.now())).due !== due) return;
		if ((old?.text ?? '') !== was) return 'Someone else saved this brief while you were writing. Copy your text, reload the page and add to theirs.';
		if (said === old?.text) return;
		// A term's brief is the team's, whoever last corrected it.
		const next = { ...old, due, text: said, by: old?.term ? old.by : ctx.me.id, at: ctx.now() };
		return { ...ctx.d, projects: ctx.d.projects.map(p => (p.id === id ? { ...p, pulse: pulses({ ...p, pulse: [next, ...(p.pulse ?? []).filter(item => item.due !== due)] }) } : p)) };
	},

	/** Post an update on a project (updates.ts). On a project with areas, `part` says which one it is about. */
	postUpdate(ctx: Ctx, id: string, words: string, part?: string): Out {
		const project = ctx.d.projects.find(p => p.id === id);
		const said = text(words, UPDATE_LENGTH);
		if (!project || !said || !postsUpdates(project, ctx.me)) return;
		const area = areaOf(project, part);
		if (project.parts?.length && !area) return `Choose what it is about: ${areasOf(project).map(one => one.name.toLowerCase()).join(', ')}.`;
		const item: ProjectUpdate = { id: ctx.uid(), by: ctx.me.id, at: ctx.now(), text: said, ...(area ? { part: area.id } : {}) };
		return { ...ctx.d, projects: ctx.d.projects.map(p => (p.id === id ? { ...p, updates: [item, ...(p.updates ?? [])] } : p)) };
	},

	/** Change the words of an update: your own, or any on a project you lead (exec, any). It stays in its area, whose channel it was posted in. */
	editUpdate({ d, me }: Ctx, id: string, updateId: string, words: string): Out {
		const project = d.projects.find(p => p.id === id);
		const item = project?.updates?.find(one => one.id === updateId);
		const said = text(words, UPDATE_LENGTH);
		if (!project || !item || !said || said === item.text || !canSeeProject(project, me) || !editsUpdate(project, me, item)) return;
		return { ...d, projects: d.projects.map(p => (p.id === id ? { ...p, updates: p.updates!.map(one => (one.id === updateId ? { ...one, text: said } : one)) } : p)) };
	},

	removeUpdate({ d, me }: Ctx, id: string, updateId: string): Out {
		const project = d.projects.find(p => p.id === id);
		const item = project?.updates?.find(one => one.id === updateId);
		if (!project || !item || !canSeeProject(project, me) || !editsUpdate(project, me, item)) return;
		const { [newsKey(project, item)]: _gone, ...hearts } = d.hearts ?? {};
		return { ...d, projects: d.projects.map(p => (p.id === id ? { ...p, updates: p.updates!.filter(one => one.id !== updateId) } : p)), ...(d.hearts ? { hearts } : {}) };
	},

	/** Heart a project's brief, or take the heart back. Anyone who can see the project. `to` sets it one way, for a reaction in Slack. */
	heartPulse({ d, me }: Ctx, id: string, due: string, to?: boolean): Out {
		const project = d.projects.find(p => p.id === id);
		if (!project || !listsProject(project, me) || !project.pulse?.some(item => item.due === due)) return;
		if (to !== undefined && to === !!project.pulse.find(item => item.due === due)!.hearts?.includes(me.id)) return;
		return { ...d, projects: d.projects.map(p => (p.id === id ? { ...p, pulse: p.pulse!.map(item => (item.due === due ? { ...item, hearts: toggle(item.hearts, me.id) } : item)) } : p)) };
	},

	/** Heart an event, a forum post, a forecasting question or a set of them, logged work on a project, a thank-you you were sent, or
	 * feedback you can read, or take the heart back. `on` is `event:<id>`, `post:<id>`, `question:<id>`, `round:<id>`, `log:<project>/<entry>`
	 * (`heartOf` in projects.ts), `news:<project>/<id>` (an update), `thanks:<id>` or `feedback:<id>`. `to` sets it one way, for a reaction in Slack. */
	heart(ctx: Ctx, on: string, to?: boolean): Out {
		const { d, me } = ctx;
		const [, kind, id] = (typeof on === 'string' && on.length <= 300 && on.match(/^(event|post|question|round|log|news|thanks|feedback):(.+)$/)) || [];
		if (!kind || !d.hearts) return;
		if (kind === 'log') {
			// Whoever can read a project's logbook. Notes in it (joined, went inactive) are not work, and take none.
			const project = d.projects.find(p => id.startsWith(p.id + '/'));
			const entry = project && canSeeProject(project, me) ? entryOf(ctx, project, id.slice(project.id.length + 1)) : undefined;
			if (!entry || entry.status) return;
		}
		if (kind === 'news') {
			// Said in words, since anyone in the team's Slack channel can press the button there.
			const project = d.projects.find(p => id.startsWith(p.id + '/'));
			if (!project?.updates?.some(item => newsKey(project, item) === on)) return 'This was deleted from the portal.';
			if (!canSeeProject(project, me)) return 'You can’t see this project in the portal.';
		}
		if (kind === 'post' && (notOpenFor(me) || !d.posts.some(p => p.id === id))) return;
		if (kind === 'question' && !d.questions.some(q => q.id === id && (q.round || !notOpenFor(me)))) return;
		if (kind === 'round' && !ROUNDS.some(round => round.id === id)) return;
		if (kind === 'thanks' && !d.thanks.some(t => t.id === id && t.toId === me.id)) return;
		if (kind === 'feedback') {
			// Said in words, since anyone in the team's Slack channel can press the button there.
			const item = d.feedback.find(f => f.id === id);
			if (!item) return 'This was deleted from the portal.';
			if (item.authorId === me.id) return 'You wrote this one.';
			if (!readsFeedback(d, item, me)) return item.setId ? 'Only exec can heart feedback on forecasts.' : item.projectId ? 'Only people on this project in the portal, and exec, can heart its feedback.' : 'You can’t see this event in the portal.';
		}
		if (kind === 'event') {
			// Calendar events are not in the database: theirs is the calendar's id and the day, "abc@google.com/2026-11-23".
			const event = d.events.find(e => e.id === id);
			if (event ? !canSee(event.audience, me.role) : !/^(organizers:)?[^\s/]+\/\d{4}-\d\d-\d\d[\dTZ:]*$/.test(id)) return;
			if (id.startsWith('organizers:') && !can(me.role, 'organizerEvents')) return;
		}
		if (to !== undefined && to === !!d.hearts[on]?.includes(me.id)) return;
		return { ...d, hearts: { ...d.hearts, [on]: toggle(d.hearts?.[on], me.id) } };
	},

	// --- Feedback on projects, events and sets of forecasts (feedback.ts) --

	/** Anyone who can see a project, an event or a set of forecasts can leave feedback on it. Unless `named` is true, nothing about who wrote it is
	 * kept. An event that is not the portal's own comes with its details, which the server fills in from the calendar itself. */
	leaveFeedback({ d, me, uid, now }: Ctx, about: { projectId?: string; part?: string; setId?: string; event?: Pick<PortalEvent, 'id'> & Partial<PortalEvent> }, words: string, named: boolean): Out {
		const said = text(words, FEEDBACK_LENGTH);
		if (!said) return;
		let on: Partial<Feedback>;
		if (about?.projectId) {
			const project = d.projects.find(p => p.id === about.projectId);
			if (!project || !listsProject(project, me)) return;
			const area = areaOf(project, about.part);
			if (project.parts?.length && !area) return `Choose what it is about: ${areasOf(project).map(one => one.name.toLowerCase()).join(', ')}.`;
			on = { projectId: project.id, ...(area ? { part: area.id } : {}) };
		} else if (about?.setId) {
			if (!ROUNDS.some(round => round.id === about.setId)) return;
			on = { setId: about.setId };
		} else {
			const own = d.events.find(event => event.id === about?.event?.id);
			const event = own ?? about?.event;
			if (!event?.id || !event.title || !event.audience) return 'This event was not found. Reload the page and try again.';
			if (!canSee(event.kind === 'meeting' ? 'members' : event.audience, me.role)) return;
			on = { eventId: event.id, ...(own ? {} : { eventTitle: text(event.title, 200), audience: event.audience }) };
		}
		const item: Feedback = { id: uid(), ...on, ...(named === true ? { authorId: me.id } : {}), text: said, at: dayKey(now()), ...(isExample(me.id) ? { example: true as const } : {}) };
		return { ...d, feedback: [item, ...d.feedback] };
	},

	/** Whoever signed it, and exec. What Atlas posted in Slack stays there. */
	removeFeedback({ d, me }: Ctx, id: string): Out {
		const item = d.feedback.find(one => one.id === id);
		if (!item || (item.authorId !== me.id && !can(me.role, 'approvals'))) return;
		const { [`feedback:${id}`]: _gone, ...hearts } = d.hearts ?? {};
		return { ...d, feedback: d.feedback.filter(one => one !== item), ...(d.hearts ? { hearts } : {}) };
	},

	// --- Features (Admin > Features, features.ts) --------------------------

	/** Exec turn part of the portal on or off for everyone. The example accounts show it as it stands. */
	setFeature({ d, me }: Ctx, id: FeatureId, on: boolean): Out {
		if (!can(me.role, 'approvals') || !has(FEATURES, id) || typeof on !== 'boolean' || featureOn(d, id) === on) return;
		if (isExample(me.id)) return 'Example accounts can’t change features. Go back to your own account first.';
		return { ...d, features: [...(d.features ?? []).filter(one => one.id !== id), { id, on }] };
	},

	// --- Project pages: notes, tables and forms ------------------------------------

	/** A project's leads add pages to it and decide who sees each one. A form starts open, with one question to edit. */
	addPage(ctx: Ctx, id: string, page: { title: string; kind: PageKind; leadsOnly?: boolean }): Out {
		if (!text(page?.title, 60) || !has(PAGE_KINDS, page.kind)) return;
		const columns: Column[] = page.kind === 'table' || page.kind === 'form'
			? [{ id: ctx.uid(), name: page.kind === 'form' ? 'Your answer' : 'Name', type: 'text' }] : [];
		return editProject(ctx, id, true, project => (project.pages.length >= 20 ? project : {
			...project, pages: [...project.pages, {
				id: ctx.uid(), title: text(page.title, 60), kind: page.kind, columns, rows: [],
				open: page.kind === 'form' ? true : undefined, leadsOnly: page.leadsOnly === true || undefined
			}]
		}));
	},

	/** Rename a page, change its text, open or close a form, set up a chart. Who sees the page is the leads' call. */
	updatePage(ctx: Ctx, id: string, pageId: string, patch: { title?: string; body?: string; open?: boolean; leadsOnly?: boolean; chart?: ChartSpec }): Out {
		const project = ctx.d.projects.find(p => p.id === id);
		const lead = !!project && leadsProject(project, ctx.me);
		return editPage(ctx, id, pageId, page => {
			const source = project?.pages.find(item => item.id === patch?.chart?.sourceId && (item.kind === 'table' || item.kind === 'form'));
			const chart = page.kind === 'chart' && patch.chart && source && source.columns.some(c => c.id === patch.chart!.groupBy) && has(MEASURES, patch.chart.measure)
				? {
					sourceId: source.id, groupBy: patch.chart.groupBy, measure: patch.chart.measure,
					valueOf: source.columns.some(c => c.id === patch.chart!.valueOf && c.type === 'number') ? patch.chart.valueOf : undefined,
					kind: patch.chart.kind === 'line' ? 'line' as const : 'bar' as const
				} : page.chart;
			return {
				...page, title: text(patch?.title, 60) || page.title,
				body: patch.body === undefined ? page.body : text(patch.body, 20000) || undefined,
				open: page.kind === 'form' && typeof patch.open === 'boolean' ? patch.open : page.open,
				leadsOnly: lead && typeof patch.leadsOnly === 'boolean' ? patch.leadsOnly || undefined : page.leadsOnly,
				chart
			};
		});
	},

	removePage(ctx: Ctx, id: string, pageId: string): Out {
		return editProject(ctx, id, true, project => ({ ...project, pages: project.pages.filter(page => page.id !== pageId) }));
	},

	addColumn(ctx: Ctx, id: string, pageId: string, column: { name: string; type: ColumnType; options?: string[]; required?: boolean }): Out {
		if (!text(column?.name, 60) || !has(COLUMN_TYPES, column.type)) return;
		const options = column.type === 'choice' ? choices(column.options) : undefined;
		if (column.type === 'choice' && !options?.length) return 'A choice needs at least one option.';
		return editPage(ctx, id, pageId, page => ((page.kind !== 'table' && page.kind !== 'form') || page.columns.length >= 30 ? page : {
			...page, columns: [...page.columns, { id: ctx.uid(), name: text(column.name, 60), type: column.type, options, required: page.kind === 'form' && column.required === true || undefined }]
		}));
	},

	updateColumn(ctx: Ctx, id: string, pageId: string, columnId: string, patch: { name?: string; options?: string[]; required?: boolean; move?: -1 | 1 }): Out {
		if (patch?.move === -1 || patch?.move === 1) {
			// Reordering: swap the column with its neighbour.
			return editPage(ctx, id, pageId, page => {
				const from = page.columns.findIndex(column => column.id === columnId);
				const to = from + patch.move!;
				if (from < 0 || to < 0 || to >= page.columns.length) return page;
				const columns = [...page.columns];
				[columns[from], columns[to]] = [columns[to], columns[from]];
				return { ...page, columns };
			});
		}
		return editPage(ctx, id, pageId, page => ({
			...page, columns: page.columns.map(column => (column.id !== columnId ? column : {
				...column, name: text(patch?.name, 60) || column.name,
				options: column.type === 'choice' && patch.options ? choices(patch.options) ?? column.options : column.options,
				required: typeof patch.required === 'boolean' ? patch.required || undefined : column.required
			}))
		}));
	},

	removeColumn(ctx: Ctx, id: string, pageId: string, columnId: string): Out {
		return editPage(ctx, id, pageId, page => ({
			...page, columns: page.columns.filter(column => column.id !== columnId),
			rows: page.rows.map(row => ({ ...row, cells: Object.fromEntries(Object.entries(row.cells).filter(([key]) => key !== columnId)) }))
		}));
	},

	addRow(ctx: Ctx, id: string, pageId: string): Out {
		return editPage(ctx, id, pageId, page => (page.kind !== 'table' || page.rows.length >= 2000 ? page : {
			...page, rows: [...page.rows, { id: ctx.uid(), cells: {}, by: ctx.me.id, at: ctx.now() }]
		}));
	},

	setCell(ctx: Ctx, id: string, pageId: string, rowId: string, columnId: string, value: Cell | null): Out {
		return editPage(ctx, id, pageId, page => {
			const column = page.columns.find(item => item.id === columnId);
			if (!column) return page;
			const cell = clean(column, value);
			return { ...page, rows: page.rows.map(row => (row.id !== rowId ? row : { ...row, cells: without(row.cells, columnId, cell) })) };
		});
	},

	removeRow(ctx: Ctx, id: string, pageId: string, rowId: string): Out {
		return editPage(ctx, id, pageId, page => ({ ...page, rows: page.rows.filter(row => row.id !== rowId) }));
	},

	/** Anyone who can see the project answers an open form; each answer becomes a row. */
	submitForm({ d, me, uid, now }: Ctx, id: string, pageId: string, answers: Record<string, Cell>): Out {
		const project = d.projects.find(p => p.id === id);
		const page = project?.pages.find(item => item.id === pageId);
		if (!project || !page || page.kind !== 'form' || !page.open || project.status !== 'active' || !canSeeProject(project, me) || page.rows.length >= 2000) return;
		if (page.leadsOnly && !leadsProject(project, me)) return;
		const cells = Object.fromEntries(page.columns.flatMap(column => {
			const cell = clean(column, answers?.[column.id] ?? null);
			return cell === undefined ? [] : [[column.id, cell]];
		}));
		if (!Object.keys(cells).length) return 'Answer at least one question.';
		const missing = page.columns.find(column => column.required && cells[column.id] === undefined);
		if (missing) return `“${missing.name}” needs an answer.`;
		const row: Row = { id: uid(), cells, by: me.id, at: now() };
		return { ...d, projects: d.projects.map(p => (p.id !== id ? p : { ...p, pages: p.pages.map(item => (item.id === pageId ? { ...item, rows: [...item.rows, row] } : item)) })) };
	},

	/** Put a notice away. Only the kinds that are just for your information can be dismissed. */
	dismissNotice({ d, me }: Ctx, key: string): Out {
		if (!/^[a-z]+:[\w-]{1,80}$/i.test(key ?? '') || me.dismissed?.includes(key)) return;
		return { ...d, people: d.people.map(p => (p.id === me.id ? { ...p, dismissed: [...(p.dismissed ?? []).slice(-280), key] } : p)) };
	},

	/** Take back what was said in setting up: a calendar added. */
	undoNotice({ d, me }: Ctx, key: string): Out {
		if (!/^calendar:[\w-]{1,80}$/i.test(key ?? '') || !me.dismissed?.includes(key)) return;
		return { ...d, people: d.people.map(p => (p.id === me.id ? { ...p, dismissed: (p.dismissed ?? []).filter(one => one !== key) } : p)) };
	},

	/** Mark a notice as checked (checkedKey in notices.ts). Only the latest are kept, apart from everything else put away. */
	checkNotice({ d, me }: Ctx, key: string): Out {
		if (!/^seen:[a-z0-9]{1,8}-[a-z0-9]{1,8}$/.test(key ?? '') || me.dismissed?.includes(key)) return;
		const seen = (one: string) => one.startsWith('seen:');
		const kept = me.dismissed ?? [];
		return { ...d, people: d.people.map(p => (p.id === me.id ? { ...p, dismissed: [...kept.filter(one => !seen(one)), ...kept.filter(seen).slice(-79), key] } : p)) };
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

	runPairing(ctx: Ctx, kind: PairingKind): Out {
		if (!can(ctx.me.role, 'pairing') || !has(PAIRINGS, kind)) return;
		return round(ctx, kind, ctx.me.id);
	}
};

/** One round of a kind, recorded as run by `by`. */
function round({ d, uid, now }: Pick<Ctx, 'd' | 'uid' | 'now'>, kind: PairingKind, by: string): Database {

		const roundId = uid();
		const earlier = new Set(d.rounds.filter(r => r.kind === kind).map(r => r.id));
		const previous = d.meetings.filter(m => m.roundId && earlier.has(m.roundId)).map((m): [string, string] => [m.a, m.b]);
		const pool = pairingPool(d, kind).map(id => d.people.find(p => p.id === id)!);
		if (kind === 'dinners') {
			// Dinners seat people at tables on an evening they share; nobody has to book anything.
			const tables = dinnerGroups(pool);
			const seated = new Set(tables.flatMap(table => table.ids));
			return { ...d, rounds: [{ id: roundId, kind, at: now().slice(0, 10), by, unpaired: pool.filter(p => !seated.has(p.id)).map(p => p.id), tables }, ...d.rounds] };
		}
		const { pairs, unpaired } = kind === 'facilitators'
			? { pairs: pairFellows(d.cohorts, d.people.filter(p => p.cohortId)), unpaired: [] }
			: kind === 'weekly' ? matchByAvailability(pool, previous) : pairUp(pool.map(p => p.id), previous);
		// A weekly pair is told when they are both free and where they could meet.
		const hint = (a: string, b: string) => {
			const [x, y] = [d.people.find(p => p.id === a)!, d.people.find(p => p.id === b)!];
			const times = stretches(sharedSlots(x, y)).slice(0, 3).join('; ');
			return { note: times ? `Both free: ${times}` : undefined };
		};
		return {
			...d,
			rounds: [{ id: roundId, kind, at: now().slice(0, 10), by, unpaired }, ...d.rounds],
			meetings: [
				...pairs.map(([a, b]): Meeting => ({ id: uid(), a, b, roundId, status: 'open', createdAt: now(), ...(kind === 'weekly' ? hint(a, b) : {}) })),
				...d.meetings
			]
		};
}

/** Monday of the week a date falls in, as YYYY-MM-DD (UTC). */
const monday = (date: Date) => {
	const day = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
	day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
	return day.toISOString().slice(0, 10);
};

/**
 * The rounds that run themselves: once a week, the weekly pairing (two or more opted in)
 * and the dinner tables (three or more interested), if that week has not had one yet.
 * Returns nothing when there is nothing to do. The server calls this; no person does.
 */
/** People reminded to log activity on a project who have still logged nothing once the grace has passed are
 * marked inactive on it, with a note in its activity (its id starts `quiet-`, which is how Atlas knows to tell
 * them). `reminded` holds "person project" for each reminder old enough: only someone who was told is marked. */
export function autoInactive(d: Database, uid: () => string, reminded: ReadonlySet<string>, now = new Date()): Database | undefined {
	let changed = false;
	const projects = d.projects.map(project => {
		if (project.status !== 'active' || automatic(project)) return project;
		const entries = activity(d, project, now);
		const quiet = [...project.leadIds, ...project.contributorIds].filter(id => !project.inactiveIds.includes(id) && !countedFor(project, id) && reminded.has(`${id} ${project.id}`) && daysQuiet(project, id, now, entries) >= NUDGE_DAYS + GRACE_DAYS);
		if (!quiet.length) return project;
		changed = true;
		const notes: LogEntry[] = quiet.map(id => ({ id: `quiet-${uid()}`, authorId: id, date: now.toISOString().slice(0, 10), hours: 0, text: `was marked inactive after ${daysQuiet(project, id, now, entries)} days without activity`, at: now.toISOString(), status: 'inactive' }));
		return { ...project, inactiveIds: [...project.inactiveIds, ...quiet], log: [...notes, ...project.log] };
	});
	return changed ? { ...d, projects } : undefined;
}

export function autoRounds(d: Database, uid: () => string, now = new Date()): Database | undefined {
	let next = d;
	for (const [kind, least] of [['weekly', 2], ['dinners', 3]] as const) {
		const ran = next.rounds.some(r => r.kind === kind && r.at >= monday(now));
		if (!ran && pairingPool(next, kind).length >= least) next = round({ d: next, uid, now: () => now.toISOString() }, kind, 'auto');
	}
	return next === d ? undefined : next;
}

export type ActionName = keyof typeof ACTIONS;

/** Ids for one action: a random prefix from the browser plus a counter, so both sides agree on them. */
export function ids(nonce: string, made: string[] = []) {
	return () => {
		const id = nonce + made.length.toString(36);
		made.push(id);
		return id;
	};
}
