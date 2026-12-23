// Portal data model. The prototype keeps everything in the browser (see store.ts);
// these types are the contract a real database would implement later.

import type { Topic } from './topics.ts';

export type Role = 'fellow' | 'member' | 'organizer' | 'exec';

export const ROLES: Record<Role, { label: string; rank: number; summary: string; grants: string[] }> = {
	fellow: {
		label: 'Fellow',
		rank: 0,
		summary: 'Has taken or is taking AISF. A fellow stays a fellow whether or not they become a member.',
		grants: [
			'Fellow-only socials, education events and meetings',
			'Your cohort and the weekly form during AISF',
			'Your own history with MAIA'
		]
	},
	member: {
		label: 'Member',
		rank: 1,
		summary: 'Admitted by application, which sets a higher bar than the fellowship.',
		grants: [
			'Member meetings and member-only discussion',
			'Member-only events: dinners, reading groups, retreats',
			'Your own history with MAIA'
		]
	},
	organizer: {
		label: 'Organizer',
		rank: 2,
		summary: 'Runs programs or facilitates an AISF cohort. Every facilitator is an organizer.',
		grants: [
			'Card access to the MAIA office',
			'Projects: their activity, Slack channels and Drive folders',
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
			'Membership decisions',
			'Card access approvals and one-on-one pairing rounds',
			'Change roles and resolve forecast questions'
		]
	}
};

export type Capability =
	| 'memberEvents' | 'post' | 'directory' | 'jobs'
	| 'register' | 'projects' | 'feedback' | 'checkin' | 'organizerEvents' | 'card'
	| 'applications' | 'approvals' | 'roles' | 'resolve' | 'pairing';

const MIN_RANK: Record<Capability, number> = {
	memberEvents: 1, post: 1, directory: 1, jobs: 1,
	projects: 2, register: 2, feedback: 2, checkin: 2, organizerEvents: 2, card: 2,
	applications: 3, approvals: 3, roles: 3, resolve: 3, pairing: 3
};

export const can = (role: Role | undefined, capability: Capability) =>
	!!role && ROLES[role].rank >= MIN_RANK[capability];

/** A project in someone's own history: their part in it and the term it is listed under ("Fall 2026"). */
export type ProjectLine = { id: string; name: string; icon: string; term: string; place: string };
export type Person = {
	id: string;
	name: string;
	email: string;
	role: Role;
	/** Degree and class year ("Bachelor's 2029"); for other degrees the year is when they finish. See studies.ts. */
	year: string;
	/** When an undergraduate expects to finish, which can differ from their class year. */
	gradYear?: number;
	/** 'December' for an undergraduate who finishes at the end of a fall term; otherwise they finish in May. */
	gradTerm?: 'December' | null;
	course: string;
	cohortId?: string;
	joined: string;
	/** Office card access, organizers only. Unset means never requested. */
	card?: CardStatus;
	/** False once someone has moved on: still listed, as an affiliate. Unset counts as active. */
	active?: boolean;
	/** Someone who has left: graduated, or no longer around. Shown greyed, as Alum. */
	alum?: boolean;
	/** Has an account but is not on the Community page, such as staff who run Operations. Set in the database. */
	unlisted?: boolean;
	/** When they took their current role, if the portal recorded it; otherwise `joined` stands in. */
	roleSince?: string;
	/** When they first became a member, an organizer and exec, from MAIA People's Involvement rows (scripts/portal-sync-people.mjs). */
	since?: Partial<Record<'member' | 'organizer' | 'exec', string>>;
	/** The terms they were a member, an organizer and exec ("Fall 2026"), one Involvement row each in MAIA People. */
	terms?: Partial<Record<'member' | 'organizer' | 'exec', string[]>>;
	/** Involvement from earlier terms that the roster cannot show: what it was, and the term when known. */
	/** Earlier terms. An AISF line can carry the cohort, how the records mark it (Attended, Completed) and the sessions counted. */
	history?: { what: string; when?: string; cohort?: string; status?: string; sessions?: number; weeks?: number[] }[];
	/** The projects they are or were on, by name, for the history of someone who is not sent projects (opening.ts). Worked out by view.ts, never stored. */
	wasOn?: ProjectLine[];
	/** The outcome of a membership application from a term before fall 2026, for a fellow who has none since. Those
	 * applications are no longer kept as records (their history is in MAIA People). For the person and exec only. */
	applied?: { at: string; status: 'pending' | 'approved' | 'declined' };
	/** A few lines about themselves, shown in the directory. */
	bio?: string;
	/** Notices they dismissed (see notices.ts). */
	dismissed?: string[];
	/** Named responsibilities on top of the role, e.g. "Operations". */
	titles?: string[];
	/** Address of a profile photo. */
	photo?: string;
	/** Opted in to be paired with someone at random each week. */
	pairUp?: boolean;
	/** Big/Little: this person's Big, and whether they want one or will take a Little. */
	bigId?: string;
	wantsBig?: boolean;
	canBig?: boolean;
	/** Meeting up: the half-hours of a normal week they are free, each with a place (see pairing.ts), and whether group dinners appeal. */
	free?: string[];
	dinners?: boolean;
	/** Sent to them and to organizers. */
	phone?: string;
	/** Where they would rather be written to, when not their sign-in address. */
	contactEmail?: string;
	/** Where calendar invitations for sessions go, when not their sign-in address (invites.ts). */
	inviteEmail?: string;
	/** What they cannot eat, for whoever orders food. Sent to them, Operations and exec. */
	dietary?: string;
	/** Member meeting topics they want to hear about (topics.ts). Sent to them and to exec. */
	interests?: Topic[];
	/** Ways of being notified they unchecked on their Profile. Unset is both on. */
	channelsOff?: Contact[];
};

// Named responsibilities that carry permissions or a project of their own.
export const SPEAKER_LEAD = 'Speaker events lead';
export const OPERATIONS = 'Operations';
/** Whoever runs the fellowship (exec, and the leads of the AISF facilitation and AISF logistics projects):
 * applications, cohort switches and every cohort's records. */
export const directsAisf = (d: Pick<Database, 'projects'>, person: Person | undefined) =>
	!!person && (can(person.role, 'applications') || d.projects.some(p => (p.tool === 'aisf' || p.tool === 'applications') && p.status === 'active' && p.leadIds.includes(person.id)));

/** Operations orders the food and sets up the rooms: sees dietary restrictions, every event, form and handbook. Exec see the same. */
export const runsOperations = (person: Person | undefined) => !!person && (can(person.role, 'approvals') || !!person.titles?.includes(OPERATIONS));

export const CARD = {
	requested: 'Requested, waiting for an exec to approve',
	approved: 'Approved, waiting for the card office to activate it',
	active: 'Active'
} as const;
export type CardStatus = keyof typeof CARD;

export type Audience = 'everyone' | 'fellows' | 'members' | 'organizers' | 'exec';

export type PortalEvent = {
	id: string;
	title: string;
	start: string;
	end?: string;
	location?: string;
	description?: string;
	audience: Audience;
	/** Where people RSVP when it is not here: the event's Luma or Partiful page. */
	url?: string;
	/** The Luma event the portal made for a member meeting, whose page is `url` (luma.ts). */
	lumaId?: string;
	/** `updates` is a date Biweekly Briefs are due (pulse.ts), which nobody attends. */
	source: 'portal' | 'calendar' | 'aisf' | 'updates';
	kind?: EventKind;
	/** The project that runs it. People on that project can change it. */
	projectId?: string;
	createdBy?: string;
	/** A meeting split into groups that meet in different places. People register for one. */
	sections?: EventSection[];
	/** Who registered for which section, in the order they did. */
	signups?: { personId: string; sectionId: string; at: string }[];
	/** What a member meeting is about (topics.ts), shown as coloured pills. */
	topics?: Topic[];
	/** A member meeting's reading list, in order. */
	readings?: { title: string; url?: string }[];
	/** Everyone on its project is sent a calendar invitation, and an update or cancellation when it changes (invites.ts). */
	invite?: boolean;
	/** Counts the changes to an event with invitations, so calendars take the latest. */
	sequence?: number;
	/** Shown once in a list, for a calendar event that is on every week (series.ts). */
	weekly?: boolean;
	/** An uploaded poster image. Only an event with one opens as the big ticket on home. */
	poster?: string;
};

// Member meetings take registration here, by section. Speaker events and socials send
// people to their Luma or Partiful page.
export const EVENT_KINDS = { meeting: 'Member meeting', speaker: 'Speaker event', social: 'Social', other: 'Other' } as const;
export type EventKind = keyof typeof EVENT_KINDS;
export const PLACES = { office: 'MAIA office (CIC)', campus: 'On campus' } as const;
export const OFFICE_ADDRESS = '245 Main St, Cambridge, MA 02142';
/** Where rooms at the CIC are booked. */
export const ROOM_BOOKING = 'https://cic245main.roomzilla.me/home/schedule';
export type EventSection = {
	id: string;
	name: string;
	place: keyof typeof PLACES;
	/** The room, for a section on campus. */
	room?: string;
	/** Seats. Unset, there is no limit. Past it, people wait in the order they registered. */
	capacity?: number;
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
/** A symbol for each reaction; the name is its tooltip. */
export const REACTION_ICONS: Record<ReactionKey, string> = {
	insightful: 'fa-solid fa-lightbulb', agree: 'fa-solid fa-check', disagree: 'fa-solid fa-xmark',
	crux: 'fa-solid fa-crosshairs', unclear: 'fa-solid fa-question', evidence: 'fa-solid fa-magnifying-glass'
};
export const REACTION_HELP: Record<ReactionKey, string> = {
	insightful: 'This taught me something', agree: 'I think this is right', disagree: 'I think this is wrong',
	crux: 'The whole argument turns on this', unclear: 'I do not follow this', evidence: 'I would want evidence for this'
};
export const REACTION_LIST = Object.entries(REACTIONS) as [ReactionKey, string][];

/** The most characters a forum post can hold. */
export const MAX_POST = 150_000;

export type Post = {
	id: string;
	title: string;
	authorId: string;
	createdAt: string;
	/** Where a linkpost's article is, and the day (YYYY-MM-DD) it was published there when its page says. */
	source?: { label: string; url: string; date?: string };
	/** Who wrote the original, for a post that passes on someone else's writing. Shown instead of the poster. */
	byline?: string;
	paragraphs: string[];
};

/** Who may change a post: whoever posted it, and exec. */
export const editsPost = (post: Post, person: Person | null | undefined) => !!person && (post.authorId === person.id || can(person.role, 'approvals'));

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
	/** When it was asked. Older questions have none. */
	at?: string;
	/** Who asked it. Questions from before members could ask have none. */
	authorId?: string;
	/** The round it belongs to (rounds.ts), if any. */
	round?: string;
	/** What it asks for, when that is a number or a date. Without one it is yes or no. */
	ask?: Ask;
	/** What a number or date question came to. A date is a number of days since 1970. */
	answer?: number;
	/** Where things stood when it was asked. */
	today?: string;
	/** The day the answer should be known by. */
	settles?: string;
};

/** The scale a number or date question is answered on. Answers past either end count as that end. */
export type Ask = { kind: 'number' | 'date'; min: number; max: number; /** Even ratios, not even steps. */ log?: boolean; step?: number; before?: string; after?: string; /** What the top of the scale is called. */ over?: string };

/** `p` is the probability of yes or, for a number or date, the best guess, with the low and high end of their range. */
export type Forecast = { questionId: string; personId: string; p: number; at: string; low?: number; high?: number; /** Someone else's: that they answered, not what they said. */ sealed?: boolean; /** With `sealed`, their points on the whole round, once all of it has its answers. */ total?: number; };

/** A question with a few answers to pick from and no right one. */
export type Poll = {
	id: string;
	title: string;
	detail?: string;
	options: string[];
	/** Read it with `audienceOf`: polls from before 22 Dec 2026 hold a role. */
	audience: PollAudience | Role;
	authorId: string;
	at: string;
	/** When it stops taking answers, if a day was set. */
	closes?: string;
	/** Set when whoever asked it, or exec, closed it by hand. */
	closedAt?: string;
	/** Each person's answer: the option's place in the list. People are sent their own answer by name and everyone else's without one. */
	votes: Record<string, number>;
};
/** Who a poll is for: everyone with an account, or without affiliates and alums, or organizers and exec. */
export type PollAudience = 'everyone' | 'fellows' | 'organizers';
export const AUDIENCES: { value: PollAudience; label: string; note: string }[] = [
	{ value: 'everyone', label: 'Everyone', note: 'Everyone in the community can respond, affiliates included' },
	{ value: 'fellows', label: 'Fellows', note: 'Active fellows, members, organizers and exec can respond' },
	{ value: 'organizers', label: 'Organizers', note: 'Organizers and exec can respond' }
];
/** Polls used to name the lowest role that could respond, and fellow, the lowest, meant everyone. */
export const audienceOf = (poll: Poll) =>
	AUDIENCES.find(a => a.value === (poll.audience === 'fellow' ? 'everyone' : poll.audience)) ?? AUDIENCES[2];
/** Whether someone is in an audience. An affiliate or alum counts only as part of everyone, whatever role they had. */
export const inAudience = (audience: PollAudience, person: Person) =>
	audience === 'everyone' || person.role === 'exec' || (standing(person) === 'active' && (audience === 'fellows' || can(person.role, 'register')));
export const mayAnswer = (poll: Poll, person: Person) => inAudience(audienceOf(poll).value, person);
export const pollOpen = (poll: Poll, now: string) => !poll.closedAt && (!poll.closes || Date.parse(poll.closes) > Date.parse(now));
/** How many picked each option, in the order of the options. */
export const tally = (poll: Poll) => poll.options.map((_, index) => Object.values(poll.votes).filter(vote => vote === index).length);

export type Cohort = {
	id: string;
	day: number; // 0 = Sunday
	time: string; // 24h, Eastern
	room: string; // the one it is usually in
	/** Its room by week number, for a term whose rooms changed from week to week. */
	rooms?: Record<string, string>;
	track: 'Undergraduate' | 'Graduate';
	facilitatorIds: string[];
	capacity: number;
	/** The cohort's Slack channel, and its facilitators' own. Fellows are sent only the first. */
	channels?: { cohort?: SlackChannel; facilitators?: SlackChannel };
	/** Facilitators who cannot make a week's session; `cover` when they asked for someone to cover it
	 * (with two facilitators, the other may run it alone). */
	away?: { week: number; personId: string; cover?: boolean }[];
	/** Facilitators from other cohorts who join a week's session to cover it. Cover is for the session, not for one person. */
	covers?: { week: number; personId: string }[];
	/** Facilitators who have said they can run a week's session. Someone in neither list has not answered. */
	confirmed?: { week: number; personId: string }[];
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
	/** Everything else the application form and its reviewers recorded. Sent only to whoever directs AISF. */
	detail?: ApplicationDetail;
};

/** A file copied over from an application form: kept outside the site and served only to people allowed to read the application. */
/** `url` is only for example data: a file under the site, shown as is in place of the copied file. */
export type FileRef = { name: string; size?: number; url?: string };
export type ApplicationDetail = {
	university?: string;
	/** Whether they said they had applied before, in their words. */
	previous?: string;
	answers: { label: string; text: string }[];
	links?: { label: string; url: string }[];
	files?: FileRef[];
	/** Each director's own stance, by person id (or the column's name where nobody matches). */
	reviews?: { by: string; stance: string; portal?: boolean }[];
	/** Automated reads of the application, kept beside the people's. */
	ai?: { by: string; verdict?: string; note?: string }[];
	scores?: { label: string; value: number; note?: string }[];
	notes?: string;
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
	/** Feedback on the curriculum or for the facilitators. */
	improve: string;
	vibes?: string;
	at: string;
};

export type RegisterStatus = 'present' | 'absent' | 'makeup' | 'excused';
/** `at`: when they were checked in at the session (the Check in dialog), for timeliness; none for a mark made by hand. */
export type RegisterEntry = { personId: string; week: number; status: RegisterStatus; by: string; at?: string };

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

// How a reviewer weighs in on a membership application: the options on offer, in the order shown.
// The same names, in the same order, lead each reviewer's "<First name> rating" column in the Airtable table.
// Four options offered until December 22, 2026 read as one of these (RENAMED_STANCES). Other older ratings, Interview
// among them, keep their name.
export const STANCES = ['Strong accept', 'Accept', 'Indifferent', 'Weak reject', 'Reject'] as const;
export type Stance = (typeof STANCES)[number];
export const RENAMED_STANCES: Record<string, Stance> = { Defer: 'Weak reject', 'AISF accept': 'Indifferent', 'AISF apply': 'Indifferent', Distance: 'Accept' };
// The decision on a membership application: one option per decision email, in the order of the Airtable
// table's Decision column. Older rows keep the decision they were given (Do AISF, Non-local reject and so on).
// The ratings set it until someone picks one by hand (decisionRule.ts).
// Setting one sends nothing: the decision email goes out only when someone ticks "Send decision email" in the table.
export const FINAL_DECISIONS = ['Accept', 'Accept (not local)', 'AISF accept', 'AISF apply', 'Reject'] as const;
// Where a review stands: the options of the table's Review status column. An application starts In review. It moves
// to Interviewing when a reviewer asked for an interview, to Discussing when its reviews conflict and to Finalized once its decision email has gone out, unless someone has
// picked a status by hand (reviewStage.ts).
export const REVIEW_STAGES = ['In review', 'Interviewing', 'Discussing', 'Finalized'] as const;
export type ReviewStage = (typeof REVIEW_STAGES)[number];
// Reviews conflict when one rating is from the first list and another from the second. Indifferent and
// older ratings such as Interview count for neither side.
export const CONFLICT_FOR = ['Strong accept', 'Accept', 'Weak accept'];
export const CONFLICT_AGAINST = ['Weak reject', 'Reject', 'Strong reject'];
/** What a facilitator is asked about a fellow who has applied for membership: where the fellow stands on each
 * axis among the facilitator's own fellows who came to at least one session. */
export const CONTEXT_AXES = {
	understanding: 'Understanding of the material', participation: 'Contribution to discussions', interest: 'Interest in AI safety'
} as const;
export type ContextAxis = keyof typeof CONTEXT_AXES;
/** What each exec scores an applicant who is a fellow on, from 1 to MAX_SCORE, beside their overall rating. The decision still follows the overall ratings alone (decisionRule.ts). */
export const EXEC_AXES = { technical: 'Technical excellence', engagement: 'Engagement', thoughtfulness: 'Thoughtfulness and vibes' } as const;
export type ExecAxis = keyof typeof EXEC_AXES;
export const MAX_SCORE = 5;
/** The standings on offer, stored as the share of fellows at or above them: 10 is the top 10%, 100 the bottom half. */
export const PERCENTILES = { 10: 'Top 10%', 25: 'Top 25%', 50: 'Top half', 100: 'Bottom half' } as const;

// A membership application, sent from the portal or synced from the application form.
// Exec sees all of them; a fellow's facilitators see that fellow's; applicants see only their own status.
export type MembershipApplication = {
	id: string;
	/** Set when the applicant is someone on the roster. */
	personId?: string;
	name: string;
	email: string;
	/** What the applicant wrote, question by question. */
	answers: { label: string; text: string }[];
	status: 'pending' | 'approved' | 'declined';
	at: string;
	/** Each reviewer's rating: one of STANCES, or an older option on a review from before. `pending` marks one
	 * saved in the portal that has not reached the reviewer's columns in Airtable yet. */
	// `older` marks one from the columns used before each reviewer had their own.
	// `scores` are on EXEC_AXES and are kept in the portal only: the table has no columns for them.
	reviews: { by: string; stance: string; note?: string; scores?: Partial<Record<ExecAxis, number>>; at: string; pending?: true; older?: true }[];
	/** The résumé and anything else attached to the form. */
	files?: FileRef[];
	/** What the fellow's facilitators say about them: a percentile on each axis, from their ranking (ranking.ts), and a note. Context for exec, not a vote.
	 * `table` marks feedback entered in Airtable, which follows the table. */
	context?: { by: string; ratings: Partial<Record<ContextAxis, number>>; note?: string; at: string; table?: true }[];
	/** What the Airtable table holds besides the reviews: shared notes, interview notes, the initial and final decisions. */
	airtable?: {
		notes?: string; interview?: string; initial?: string; final?: string;
		/** `final` was set in the portal (or cleared, when it is missing) and has not reached the row's Decision column yet. */
		finalPending?: true;
		/** Whether the ratings set `final` (decisionRule.ts) and may change it again. False once someone has picked or cleared one by hand. */
		finalAuto?: boolean;
		/** Reviewers who took their rating back, with the comment they left. `pending` while their column still has to be emptied. */
		withdrawn?: { by: string; note?: string; pending?: true }[];
		/** Where the review stands (REVIEW_STAGES), from the row's Review status. */
		stage?: string;
		/** Whether the portal chose `stage` and may change it again. False once someone has picked one by hand. */
		stageAuto?: boolean;
		/** `stage` was set in the portal and has not reached the row's Review status column yet. */
		stagePending?: true;
		/** The application's row in the Membership Applications table, which the portal reads and writes reviews to. */
		row?: string;
		/** Why exec should look at it again: the row's "Review flag" when "Needs exec review" is ticked. Exec only. */
		flag?: string;
		/** The day the decision email went out (YYYY-MM-DD), from the table or the exec mailbox record in MAIA People. Set means the applicant has heard. */
		emailedAt?: string;
		/** Their MAIA People record, and what its History table holds from before: one line per program and term. */
		maiaId?: string; past?: { what: string; when: string; note?: string }[];
		/** Lines held back from `past`, with why: before an undergraduate's time, or matched by name and not yet confirmed. Exec see them on Checks. */
		pastFlagged?: { what: string; when: string; note?: string; why: string }[];
		/** The form's Basic Info answers the roster may not hold, and how long they said the application took (h:mm). */
		school?: string; year?: string; major?: string; took?: string;
		/** Their answers to the form's yes-or-no questions (organizing, a chat with exec, facilitating AISF, attending in person), as label and answer. */
		interests?: [string, string][];
		/** The résumé attached to the row. Airtable's links expire after a few hours; each sync brings fresh ones. */
		resume?: { name: string; url: string }[];
	};
	/** Pangram's reading of the written answers: the share that is AI-written and AI-assisted, 0 to 1. */
	ai?: {
		ai: number; assisted: number; label: string; version?: string; at: string;
		/** The stretches Pangram flagged: answer number `a`, characters `s` to `e`, AI-written or AI-assisted. */
		marks?: { a: number; s: number; e: number; k: 'ai' | 'assisted' }[];
		/** Pangram's id for the check, which fetches its full result again. */
		task?: string;
	};
};

/** Where a facilitator puts each of their own fellows, one row a term (ranking.ts). Sent only to that facilitator. */
export type Ranking = { by: string; term: string; ranks: Partial<Record<ContextAxis, Record<string, number>>>; at: string };

/** A fellow a facilitator singled out for a week's session. */
export type Standout = { personId: string; week: number; by: string; note?: string };

/** A facilitator's reflection on one of their sessions, from the facilitator reflection form.
 * Ratings are 1 to 7. Read by the cohort's facilitators, AISF directors and exec. */
export type Reflection = {
	id: string; by: string; cohortId: string; week: number;
	discussion: number; pacing: number; engagement: number;
	notes?: string; curriculum?: string; logistics?: string; vibes?: string; at: string;
};

// A project: a piece of MAIA's work with people on it. Leads run it; contributors
// help. Everyone on it keeps the logbook, which is how the rest of MAIA sees progress.
export const VISIBILITY = { members: 'Members', organizers: 'Organizers', exec: 'Exec only', private: 'Only people on it' } as const;
export type Visibility = keyof typeof VISIBILITY;

export type LogEntry = {
	id: string; authorId: string; date: string; hours: number; text: string; at: string;
	/** Set on a note that is not work, about the entry's author: they marked themselves inactive or active again,
	 * joined, became a lead or a contributor, or left. */
	status?: 'active' | 'inactive' | 'joined' | 'lead' | 'contributor' | 'left';
	/** An automatic entry (id "auto:…") a lead deleted: kept so the portal does not count it again, and never shown. */
	hidden?: true;
};

/** One of a project's Biweekly Briefs (pulse.ts). `due` is the date it was for, `by` and `at` who saved it last and when, `hearts` who hearted it. */
export type Pulse = {
	due: string; text: string; at: string; hearts?: string[];
	/** Empty on one nobody signed. */
	by: string;
	/** A brief on a whole term, "Fall 2026", which has no due date to show. */
	term?: string;
};

/** Something a project's people wrote about it on any day (updates.ts), next to its briefs. `at` is when it was posted. Hearts are kept
 * under `news:<project>/<id>`. */
export type ProjectUpdate = {
	id: string; by: string; at: string; text: string;
	/** The area it is about, on a project that has them (`areasOf` in projects.ts): MAIN_AREA or a part's id. */
	part?: string;
};
/** The most one holds, in characters. */
export const UPDATE_LENGTH = 2000;

/** Feedback on a project, an event or a set of forecasts (feedback.ts; `setId` is the round's id in rounds.ts). Without a name there is no `authorId`, and `at` is only the day,
 * so that nothing kept says who wrote it. `eventTitle` and `audience` are copied from an event on MAIA's calendars. */
export type Feedback = {
	id: string; projectId?: string; eventId?: string; setId?: string; eventTitle?: string; audience?: Audience;
	authorId?: string; text: string; at: string;
	/** The area of the project it is about, as on ProjectUpdate. */
	part?: string;
	/** Written by an example account. */
	example?: true;
};
/** The most one holds, in characters. */
export const FEEDBACK_LENGTH = 2000;

// A project can grow pages of its own: notes, a table, or a form whose answers land in a table.
export const COLUMN_TYPES = { text: 'Short text', long: 'Long text', number: 'Number', date: 'Date', check: 'Checkbox', choice: 'Choice' } as const;
export type ColumnType = keyof typeof COLUMN_TYPES;
export type Column = { id: string; name: string; type: ColumnType; options?: string[]; /** Form: must be answered. */ required?: boolean };
export type Cell = string | number | boolean;
export type Row = { id: string; cells: Record<string, Cell>; by?: string; at: string };
export const PAGE_KINDS = { notes: 'Notes', table: 'Table', form: 'Form', chart: 'Chart' } as const;
export type PageKind = keyof typeof PAGE_KINDS;
export type ProjectPage = {
	id: string;
	title: string;
	kind: PageKind;
	/** Notes: the text. Form: the line shown above the questions. */
	body?: string;
	/** Table: its columns. Form: its questions. */
	columns: Column[];
	/** Table: its rows. Form: the answers sent in. */
	rows: Row[];
	/** Form: whether it is taking answers. */
	open?: boolean;
	/** Shown only to the project's leads (and exec, who see every page). */
	leadsOnly?: boolean;
	/** Chart: which page's rows it draws, and how. */
	chart?: ChartSpec;
};

// A chart counts or totals the rows of a table or form on the same project.
export const MEASURES = { count: 'Number of rows', sum: 'Total of', average: 'Average of' } as const;
export type ChartSpec = {
	sourceId: string;
	/** The column whose values become the bars or points. */
	groupBy: string;
	measure: keyof typeof MEASURES;
	/** For a total or an average: the number column. */
	valueOf?: string;
	kind: 'bar' | 'line';
};

/** Everyone on a project is asked for a logbook entry after this many days without one. Three days later (GRACE_DAYS)
 * they are marked inactive, so ten days without activity in all. */
export const NUDGE_DAYS = 7;

// Where a project talks. The portal keeps records; conversation happens in Slack.
// People added to a project are added to its Slack channel. Its Drive folder is only a link: sharing is done in Drive.
export const PROJECT_FACTS = { slack: 'Slack channel', drive: 'Google Drive folder' } as const;
/** The id in a Drive folder's address, or empty when the address is not a folder's. */
export const driveFolder = (value: string) => value.trim().match(/^https:\/\/drive\.google\.com\/drive\/(?:u\/\d+\/)?folders\/([A-Za-z0-9_-]{10,})/)?.[1] ?? '';
/** A project's channel and folder. `slackId` is the channel's id in Slack, taken from its link, which is what makes the name a link. `doc` is the Google Doc
 * Atlas copies its briefs and updates into (projectDocs.ts), and `plan` its Planning Doc. */
export type ProjectFacts = Partial<Record<keyof typeof PROJECT_FACTS, string>> & { slackId?: string; doc?: string; plan?: string; /** The semesters the project covers, as its leads typed them. An archived one with none typed has them worked out (ranIn in history.ts). */ ran?: string };
/** The address of a Google Doc, or empty when it is not one. */
export const googleDoc = (value: string) => value.trim().match(/^https:\/\/docs\.google\.com\/document\/(?:u\/\d+\/)?d\/[A-Za-z0-9_-]{10,}(?:[/?#]\S*)?$/)?.[0] ?? '';
/** The id in a Google Doc's address. */
export const docId = (value: string | undefined) => value?.match(/\/document\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]{10,})/)?.[1];
/** A Slack channel: its name, and its id when known. */
export type SlackChannel = { name: string; id?: string };
/** The channel id in a link copied from Slack ("…/archives/C0123ABCD"), in the portal's own channel link, or an id on its own. Empty when there is none. */
export const slackId = (value: string) => value.trim().match(/(?:\/archives\/|[?&]channel=|^)([CG][A-Z0-9]{8,})(?:[/?#&]|$)/)?.[1] ?? '';
/** Where a channel opens: Slack sends the reader to it in their own workspace. */
export const slackUrl = (id: string) => `https://slack.com/app_redirect?channel=${id}`;
/** A Slack channel's name as Slack writes it: lower case, no spaces, no leading #. Empty when it cannot be one. */
export const slackName = (value: string) => {
	const name = value.trim().replace(/^#/, '').toLowerCase();
	return /^[a-z0-9][a-z0-9_-]{0,79}$/.test(name) ? name : '';
};

/** A role on a project besides lead, such as Facilitator or Curriculum. Someone can hold several, and be a lead as well.
 * `slack` is the channel of the people who hold it, and `drive` the address of their subfolder. */
export type ProjectPart = { id: string; name: string; personIds: string[]; slack?: SlackChannel; drive?: string };

export type Project = {
	id: string;
	name: string;
	summary: string;
	/** Chosen from the name and description when the project is created (see projects.ts). */
	icon: string;
	/** proposed: waiting for an exec to approve it. */
	status: 'proposed' | 'active' | 'closed' | 'declined';
	visibility: Visibility;
	/** Always true: anyone who can see a project may ask to join it, and its leads or exec answer. Leads can always add people. */
	open: boolean;
	leadIds: string[];
	/** The lead to go to about the project. Unset, it is the first lead. */
	contactId?: string;
	contributorIds: string[];
	/** Its roles besides lead, and who holds each. Everyone in one is also in `leadIds` or `contributorIds`. Most projects have none. */
	parts?: ProjectPart[];
	/** People who asked to help and are waiting for a lead. */
	requestIds: string[];
	/** People on the project who are marked inactive: no reminders. */
	inactiveIds: string[];
	/** `organizersOnly`: sent to organizers and exec only, whoever else can see the project. */
	links: { label: string; url: string; organizersOnly?: boolean }[];
	/** Standing facts shown on the project page. An empty one is not shown. */
	facts?: ProjectFacts;
	/** Never stored: view.ts tells whoever is not sent `facts` that the project has a Slack channel, without saying which. */
	inSlack?: true;
	pages: ProjectPage[];
	/** A built-in workspace that belongs to this project, e.g. the AISF pages. 'activity': a programme people take
	 *  part in (its leads facilitate, its contributors are the participants), listed under Programs, not Projects. */
	/** `membership` was the old Member apps project; member applications are exec's Applications page now, and view.ts sends no such project. */
	tool?: 'aisf' | 'membership' | 'applications' | 'activity';
	proposedBy: string;
	createdAt: string;
	log: LogEntry[];
	/** Its briefs, newest first, one for each due date. */
	pulse?: Pulse[];
	/** Its updates, newest first, posted on any day. */
	updates?: ProjectUpdate[];
};

/** What someone can be told about. Everyone is told about all of it, by email and on Slack (`CONTACT`). */
export type NoticeKind =
	/** An AISF session or member meeting you are in is tomorrow. */
	| 'sessions'
	/** You have not logged activity on a project recently. */
	| 'projectUpdate'
	/** Your weekly AISF form is due. */
	| 'attendanceForm'
	/** A new project is posted. */
	| 'newProject'
	/** Someone hearted a thank-you you sent them. Shown on the portal only. */
	| 'hearted'
	/** Someone asks you for a one-on-one, or you are paired. */
	| 'chat'
	/** Something is waiting for your decision. */
	| 'requests'
	/** Someone thanks you. */
	| 'thanks';
/** A thank-you from one person to another. New ones always carry the sender's name (`named`). Some from
 * before 23 Dec 2026 were sent without it, and the person thanked is still not told who sent those. Nobody else is sent any. */
export type Thanks = { id: string; toId: string; fromId: string; text: string; named?: boolean; at: string };

/** The ways someone is notified: a checkbox each on their Profile, both on until unchecked. */
export const CONTACT = { email: 'Email', slack: 'Slack' } as const;
export type Contact = keyof typeof CONTACT;
export const notifiedBy = (person: Person, channel: Contact) => !person.channelsOff?.includes(channel);

export const PAIRINGS = {
	weekly: 'Weekly, everyone who opted in',
	dinners: 'Group dinners',
	organizers: 'Organizers with organizers',
	members: 'Members with members',
	facilitators: 'Facilitators with their fellows'
} as const;
export type PairingKind = keyof typeof PAIRINGS;

export type PairingRound = {
	id: string; kind: PairingKind; at: string; by: string; unpaired: string[];
	/** Dinner rounds seat people at tables instead of pairing them. */
	tables?: { block: string; ids: string[] }[];
};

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
	/** Who hearted an event or a forum post in Home's feed, by `event:<id>`, `post:<id>` or `question:<id>`. A brief holds its own.
	 * Missing until the database has the table. */
	hearts?: Record<string, string[]>;
	posts: Post[];
	annotations: Annotation[];
	comments: Comment[];
	questions: Question[];
	forecasts: Forecast[];
	polls: Poll[];
	thanks: Thanks[];
	cohorts: Cohort[];
	applications: Application[];
	forms: WeeklyForm[];
	register: RegisterEntry[];
	standouts: Standout[];
	reflections: Reflection[];
	rankings: Ranking[];
	switches: SwitchRequest[];
	membership: MembershipApplication[];
	projects: Project[];
	rounds: PairingRound[];
	meetings: Meeting[];
	feedback: Feedback[];
	/** What exec have turned on or off for the whole portal (features.ts). */
	features: Feature[];
};

export type FeatureId = 'topics';
export type Feature = { id: FeatureId; on: boolean };

/** Example records for trying the portal: people whose id starts "example-" and the cohort "Example".
 * Only example accounts are sent them, and example accounts are sent nothing else (server/portal/worlds.ts). */
export const isExample = (id: string | undefined) => !!id && /^example(-|$)/i.test(id);

// Fall 2026 fellowship weeks, Wednesday to Tuesday.
// `attendance` says what decides who came: 'forms' (this term: a fellow came to a session exactly when they sent
// the weekly attendance form naming it, or an organizer recorded them in Airtable's attendance table) or 'register' (facilitators' marks, with forms as a fallback).
export const TERM: { label: string; start: string; weeks: number; attendance: 'forms' | 'register' } = { label: 'Fall 2026', start: '2026-09-30', weeks: 8, attendance: 'forms' };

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

/** Where someone stands: around and taking part, around and not, or gone. */
export type Standing = 'active' | 'inactive' | 'alum';
export const standing = (person: Person): Standing => (person.alum ? 'alum' : person.active === false ? 'inactive' : 'active');
/** An affiliate is a past fellow, member or organizer who is not active this semester: a tier below fellow and
 * member. Exec on leave stay exec. A past member is a member again once they say on the spring check-in that they
 * are staying; a past fellow who was never a member applies for membership like any other fellow. */
export const isAffiliate = (role: Role, where: Standing) => where === 'inactive' && role !== 'exec';
/** The name a role goes by for someone with this standing: Affiliate, Alum, Inactive exec, or the role itself. */
export const roleLabel = (role: Role, where: Standing) =>
	where === 'alum' ? 'Alum' : isAffiliate(role, where) ? 'Affiliate' : where === 'inactive' ? `Inactive ${ROLES[role].label.toLowerCase()}` : ROLES[role].label;
/** What a standing means for a role, for the hover text on its badge. */
export function standingNote(role: Role, where: Standing): string {
	if (where === 'alum') return 'Has graduated or left MAIA.';
	if (role === 'fellow') return where === 'active' ? 'An active fellow: said at the start of the semester that they want to stay involved.' : 'A past fellow who is not active this semester. Becoming a member takes a membership application.';
	if (role === 'member') return where === 'active' ? 'An active member: expected at two member meetings a month.' : 'A past member who is not active this semester. Saying they are staying on the spring check-in makes them a member again.';
	if (role === 'organizer') return where === 'active' ? '' : 'A past organizer who is not active this semester. Saying they are staying on the spring check-in makes them a member again.';
	return where === 'active' ? '' : 'Not active as exec this semester.';
}
