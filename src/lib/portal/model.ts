// Portal data model. The prototype keeps everything in the browser (see store.ts);
// these types are the contract a real database would implement later.

export type Role = 'fellow' | 'member' | 'organizer' | 'exec';

export const ROLES: Record<Role, { label: string; rank: number; summary: string; grants: string[] }> = {
	fellow: {
		label: 'AISF Fellow',
		rank: 0,
		summary: 'Enrolled in this term’s AI Safety Fundamentals cohort.',
		grants: [
			'Your cohort, weekly form, makeup and switch requests',
			'Open events and fellowship sessions',
			'Read and comment in the forum, place forecasts'
		]
	},
	member: {
		label: 'Member',
		rank: 1,
		summary: 'Admitted MAIA member.',
		grants: [
			'Member-only events: dinners, reading groups, retreats',
			'Start forum posts as well as comment',
			'Member directory, job board and one-on-ones'
		]
	},
	organizer: {
		label: 'Organizer',
		rank: 2,
		summary: 'Runs programs or facilitates an AISF cohort. Every facilitator is an organizer.',
		grants: [
			'Card access to the MAIA office',
			'Post and lead job listings',
			'Attendance register for cohorts and event check-in',
			'Aggregate weekly feedback (three or more responses)',
			'Organizer-only planning events'
		]
	},
	exec: {
		label: 'Exec',
		rank: 3,
		summary: 'Executive board.',
		grants: [
			'AISF applications and decisions',
			'Cohort switch and membership approvals',
			'Card access approvals and one-on-one pairing rounds',
			'Change roles and resolve forecast questions'
		]
	}
};

export type Capability =
	| 'memberEvents' | 'post' | 'directory' | 'jobs'
	| 'register' | 'feedback' | 'checkin' | 'organizerEvents' | 'postJob' | 'card'
	| 'applications' | 'approvals' | 'roles' | 'resolve' | 'pairing';

const MIN_RANK: Record<Capability, number> = {
	memberEvents: 1, post: 1, directory: 1, jobs: 1,
	register: 2, feedback: 2, checkin: 2, organizerEvents: 2, postJob: 2, card: 2,
	applications: 3, approvals: 3, roles: 3, resolve: 3, pairing: 3
};

export const can = (role: Role | undefined, capability: Capability) =>
	!!role && ROLES[role].rank >= MIN_RANK[capability];

export type Person = {
	id: string;
	name: string;
	email: string;
	role: Role;
	year: string;
	course: string;
	cohortId?: string;
	joined: string;
	/** Office card access, organizers and execs only. Unset means never requested. */
	card?: CardStatus;
};

export const CARD = {
	requested: 'Requested, waiting for an exec to approve',
	approved: 'Approved, waiting for the card office to activate it',
	active: 'Active'
} as const;
export type CardStatus = keyof typeof CARD;

export type Audience = 'everyone' | 'fellows' | 'members' | 'organizers';

export type PortalEvent = {
	id: string;
	title: string;
	start: string;
	end?: string;
	location?: string;
	description?: string;
	audience: Audience;
	url?: string;
	source: 'portal' | 'calendar' | 'aisf';
};

export const REACTIONS = {
	insightful: 'Insightful',
	agree: 'Agree',
	disagree: 'Disagree',
	crux: 'Crux',
	unclear: 'Unclear',
	evidence: 'Needs evidence'
} as const;
export type ReactionKey = keyof typeof REACTIONS;
export const REACTION_LIST = Object.entries(REACTIONS) as [ReactionKey, string][];

export type Post = {
	id: string;
	title: string;
	authorId: string;
	createdAt: string;
	source?: { label: string; url: string };
	paragraphs: string[];
};

// A highlighted span of a post paragraph, optionally with a reaction or a margin note.
export type Annotation = {
	id: string;
	postId: string;
	para: number;
	start: number;
	end: number;
	authorId: string;
	createdAt: string;
	reaction?: ReactionKey;
	note?: string;
};

export type Comment = {
	id: string;
	postId: string;
	parentId?: string;
	authorId: string;
	createdAt: string;
	body: string;
	quote?: string;
	votes: Record<string, 1 | -1>;
	reactions: Partial<Record<ReactionKey, string[]>>;
};

export type Question = {
	id: string;
	title: string;
	detail: string;
	topic: 'AI' | 'MAIA';
	closes: string;
	outcome?: boolean;
	resolvedAt?: string;
};

export type Forecast = { questionId: string; personId: string; p: number; at: string };

export type Cohort = {
	id: string;
	day: number; // 0 = Sunday
	time: string; // 24h, Eastern
	room: string;
	track: 'Undergraduate' | 'Graduate';
	facilitatorIds: string[];
	capacity: number;
};

// The decisions AISF admissions record in Airtable.
export const DECISIONS = ['Accept', 'Advanced', 'Spring accept', 'Distance', 'Reapply'] as const;
export type Decision = (typeof DECISIONS)[number];

export type Application = {
	id: string;
	name: string;
	email: string;
	year: string;
	course: string;
	track: Cohort['track'];
	mlBackground: number;
	submittedAt: string;
	decision?: Decision;
	cohortId?: string;
};

export type WeeklyForm = {
	id: string;
	personId: string;
	week: number;
	cohortId: string;
	session: number;
	readings: number;
	facilitation: number;
	takeaway: string;
	improve: string;
	at: string;
};

export type RegisterStatus = 'present' | 'absent' | 'makeup' | 'excused';
export type RegisterEntry = { personId: string; week: number; status: RegisterStatus; by: string };

export type SwitchRequest = {
	id: string;
	personId: string;
	kind: 'makeup' | 'permanent';
	week?: number;
	from: string;
	to: string;
	reason: string;
	status: 'pending' | 'approved' | 'declined';
	reviewedBy?: string;
	at: string;
};

export type MembershipApplication = {
	id: string;
	personId: string;
	why: string;
	status: 'pending' | 'approved' | 'declined';
	at: string;
};

// A piece of work organizers need hands for. Leads run it; one lead is the point of contact.
export type Job = {
	id: string;
	title: string;
	description: string;
	area: string;
	leadIds: string[];
	contactId: string;
	helperIds: string[];
	/** Helpers wanted, if the leads have a number in mind. */
	wanted?: number;
	due?: string;
	status: 'open' | 'closed';
	createdAt: string;
	updates: { id: string; authorId: string; at: string; body: string }[];
};

export const PAIRINGS = {
	organizers: 'Organizers with organizers',
	members: 'Members with members',
	facilitators: 'Facilitators with their fellows'
} as const;
export type PairingKind = keyof typeof PAIRINGS;

export type PairingRound = { id: string; kind: PairingKind; at: string; by: string; unpaired: string[] };

// A one-on-one. Booked directly (a is the person who asked) or created by a pairing round.
export type Meeting = {
	id: string;
	a: string;
	b: string;
	roundId?: string;
	at?: string;
	place?: string;
	note?: string;
	/** open: matched, no time yet. proposed: `proposedBy` suggested `at`. */
	status: 'open' | 'proposed' | 'confirmed' | 'declined';
	proposedBy?: string;
	createdAt: string;
};

export type Database = {
	people: Person[];
	events: PortalEvent[];
	rsvps: Record<string, string[]>;
	checkins: Record<string, string[]>;
	posts: Post[];
	annotations: Annotation[];
	comments: Comment[];
	questions: Question[];
	forecasts: Forecast[];
	cohorts: Cohort[];
	applications: Application[];
	forms: WeeklyForm[];
	register: RegisterEntry[];
	switches: SwitchRequest[];
	membership: MembershipApplication[];
	jobs: Job[];
	rounds: PairingRound[];
	meetings: Meeting[];
};

// Fall 2026 fellowship weeks, Wednesday to Tuesday.
export const TERM = { label: 'Fall 2026', start: '2026-09-30', weeks: 8 };

// Dates are held at noon UTC so they stay on the same Eastern calendar day across the clock change.
export function weekRange(week: number): { start: Date; end: Date } {
	const start = new Date(TERM.start + 'T12:00:00Z');
	start.setUTCDate(start.getUTCDate() + (week - 1) * 7);
	const end = new Date(start);
	end.setUTCDate(end.getUTCDate() + 6);
	return { start, end };
}

const easternDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });

/** Days since the term started, in Eastern calendar days. */
const termDay = (now: Date) =>
	Math.round((Date.parse(easternDay.format(now) + 'T12:00:00Z') - Date.parse(TERM.start + 'T12:00:00Z')) / 864e5);

export const currentWeek = (now = new Date()) => Math.max(1, Math.min(TERM.weeks, Math.floor(termDay(now) / 7) + 1));
export const termOver = (now = new Date()) => termDay(now) >= TERM.weeks * 7;
