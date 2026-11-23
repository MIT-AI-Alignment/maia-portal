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
		summary: 'Admitted MAIA member with office access.',
		grants: [
			'Member-only events: dinners, reading groups, retreats',
			'Start forum posts as well as comment',
			'Member directory'
		]
	},
	organizer: {
		label: 'Organizer',
		rank: 2,
		summary: 'Runs programs or facilitates an AISF cohort.',
		grants: [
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
			'Change roles and resolve forecast questions'
		]
	}
};

export type Capability =
	| 'memberEvents' | 'post' | 'directory'
	| 'register' | 'feedback' | 'checkin' | 'organizerEvents'
	| 'applications' | 'approvals' | 'roles' | 'resolve';

const MIN_RANK: Record<Capability, number> = {
	memberEvents: 1, post: 1, directory: 1,
	register: 2, feedback: 2, checkin: 2, organizerEvents: 2,
	applications: 3, approvals: 3, roles: 3, resolve: 3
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
};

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

export const DECISIONS = ['Accept', 'Weak accept', 'Spring accept', 'Distance', 'Reject'] as const;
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
