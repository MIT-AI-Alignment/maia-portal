// Who can see a project, who is on it, and who owes it an update.
import { NUDGE_DAYS, VISIBILITY, can } from './model.ts';
import { PROJECTS_OPEN, insider } from './opening.ts';
import type { LogEntry, Person, Project, SlackChannel } from './model.ts';

export const onProject = (project: Project, personId: string) =>
	project.leadIds.includes(personId) || project.contributorIds.includes(personId);
/** Its leads, and exec, who can do anything on any project. */
export const leadsProject = (project: Project, person: Person) => project.leadIds.includes(person.id) || can(person.role, 'approvals');

/** Who can change or delete an entry in a project's activity. Its leads and exec: every entry, the notes (joined,
 * became a lead, went inactive) and the automatic ones included. Whoever wrote an entry: their own logged work. */
export const editsEntry = (project: Project, person: Person, entry: LogEntry) =>
	leadsProject(project, person) || (!entry.status && !entry.id.startsWith('auto:') && entry.authorId === person.id);

/** What a heart on logged work is kept under. */
export const heartOf = (project: Project, entry: Pick<LogEntry, 'id'>) => `log:${project.id}/${entry.id}`;

/** Someone's roles on a project: "Lead" alone, since a lead does what every role does, else the roles they hold, or "Contributor" with none. */
export function placesOf(project: Project, personId: string): string[] {
	if (project.leadIds.includes(personId)) return ['Lead'];
	const held = (project.parts ?? []).filter(part => part.personIds.includes(personId)).map(part => part.name);
	return held.length ? held : onProject(project, personId) ? ['Contributor'] : [];
}
/** Those roles in one line: "Facilitator & Curriculum". */
export const placeLine = (project: Project, personId: string) => placesOf(project, personId).join(' & ');
/** The same person off every role, for when they leave. */
export const withoutParts = (project: Project, personId: string): Pick<Project, 'parts'> =>
	project.parts ? { parts: project.parts.map(part => ({ ...part, personIds: part.personIds.filter(id => id !== personId) })) } : {};

/** A project's Slack channels: its own first, then its roles'. Atlas posts in its own. */
export const channelsOf = (project: Pick<Project, 'facts' | 'parts'>): SlackChannel[] => [
	...(project.facts?.slack ? [{ name: project.facts.slack, ...(project.facts.slackId ? { id: project.facts.slackId } : {}) }] : []),
	...(project.parts ?? []).flatMap(part => (part.slack?.name ? [part.slack] : []))
];
/** The id of a project's first area, which has the project's own channel and folder. */
export const MAIN_AREA = 'main';
export type Area = { id: string; name: string; slack?: SlackChannel; drive?: string };
/** What updates and feedback are sorted into on a project with roles: logistics, whose channel and folder are the project's own, then one for
 * each role, facilitators last. Without roles there are none. */
export function areasOf(project: Pick<Project, 'facts' | 'parts'>): Area[] {
	if (!project.parts?.length) return [];
	const last = (name: string) => Number(/^facilitator/i.test(name));
	return [
		{ id: MAIN_AREA, name: 'Logistics', slack: channelsOf({ facts: project.facts })[0], drive: project.facts?.drive },
		...[...project.parts].sort((a, b) => last(a.name) - last(b.name)).map(part => ({ id: part.id, name: part.name.replace(/^facilitator$/i, 'Facilitators'), slack: part.slack, drive: part.drive }))
	];
}
export const areaOf = (project: Pick<Project, 'facts' | 'parts'>, part: string | undefined) => areasOf(project).find(area => area.id === part);
/** Where Atlas posts about an area: its channel, or the project's own when it has none. */
export const channelFor = (project: Pick<Project, 'facts' | 'parts'>, part?: string): SlackChannel | undefined => {
	const own = areaOf(project, part)?.slack;
	return own?.id ? own : channelsOf({ facts: project.facts })[0];
};
/** The areas someone works on, to start them on the right one: the roles they hold, else logistics. */
export const areaFor = (project: Project, personId: string) => areasOf(project).find(area => project.parts?.some(part => part.id === area.id && part.personIds.includes(personId)))?.id ?? (project.parts?.length ? MAIN_AREA : undefined);

/** Who belongs in each of a live project's channels. Without roles, everyone on it is in its channel. With roles, leads are in
 * all of them and everyone else in the channel of each role they hold. */
export function channelRosters(project: Project): { channel: SlackChannel; personIds: string[] }[] {
	if (project.status !== 'active') return [];
	const everyone = [...project.leadIds, ...project.contributorIds];
	const [own] = channelsOf({ facts: project.facts });
	return [
		...(own ? [{ channel: own, personIds: project.parts?.length ? project.leadIds : everyone }] : []),
		...(project.parts ?? []).flatMap(part => (part.slack?.name ? [{ channel: part.slack, personIds: [...new Set([...project.leadIds, ...part.personIds])] }] : []))
	];
}

/** Projects that were folded into another, by their old id, so that links to them still open. */
export const MOVED: Record<string, string> = {
	'aisf-curriculum': 'aisf', 'aisf-facilitation': 'aisf', 'aisf-logistics': 'aisf',
	'aisf-curriculum-spring-2027': 'aisf', 'aisf-facilitation-spring-2027': 'aisf', 'aisf-logistics-spring-2027': 'aisf',
	'mm-facilitation': 'member-meetings', 'mm-preparation': 'member-meetings', 'mm-logistics': 'member-meetings'
};

/** Who to go to about a project: the lead named for it, otherwise the first lead. */
export const contactOf = (project: Project) => (project.contactId && project.leadIds.includes(project.contactId) ? project.contactId : project.leadIds[0]);

/** The pages of a project this person is shown: pages marked for leads go to its leads and to exec. */
export const pagesFor = (project: Project, person: Person) =>
	leadsProject(project, person) ? project.pages : project.pages.filter(page => !page.leadsOnly);

/** All of a project (its hours, activity, pages, Slack channel and Drive folder) is for organizers and exec only, whoever is on it
 * (David, 23 Dec 2026). Organizers see all of every live project, except one marked exec-only or private before projects lost their
 * settings. A proposal is seen only by exec and whoever proposed it. Everyone else sees at most what `listsProject` allows. */
export function canSeeProject(project: Project, person: Person): boolean {
	if (!insider(person)) return false;
	if (onProject(project, person.id)) return true;
	const undecided = project.status === 'proposed' || project.status === 'declined';
	if (can(person.role, 'approvals')) return true;
	if (undecided) return project.proposedBy === person.id;
	if (project.visibility === 'private') return false;
	if (project.visibility === 'exec') return false;
	return true;
}

/** A project's Overview: its notes page called Overview, shown at the top of the project rather than as a page of its own. */
export const overviewOf = (project: Project) => project.pages.find(page => page.kind === 'notes' && page.title === 'Overview');
/** The pages this person is shown besides the Overview: what is listed under the project in the sidebar. */
export const otherPages = (project: Project, person: Person) => pagesFor(project, person).filter(page => page !== overviewOf(project));

/** A project a team works on, rather than a program people take part in or one that only counts facilitated sessions. */
export const isTeam = (project: Project) => !project.tool || project.tool === 'applications' || (project.tool === 'aisf' && !!project.parts?.length);

/** Whether a project is listed for this person at all. Fellows, members and affiliates are shown none until projects open to them
 * (`open`, opening.ts). Then they get every live one: what it is, who is on it and its updates, without its hours, activity, pages,
 * Slack channel or Drive folder (view.ts), and with no page of its own to open. Programs, and a project that only counts AISF sessions, are left out. */
export const listsProject = (project: Project, person: Person, open = PROJECTS_OPEN) =>
	canSeeProject(project, person) || (open && project.status === 'active' && project.visibility !== 'exec' && project.visibility !== 'private' && isTeam(project));

/** The organizing interest form, with a project already chosen when one is given. Where fellows, members and affiliates ask to join one. */
export const helpForm = (project?: Project) => `/portal/forms/organizing/${project ? `?project=${encodeURIComponent(project.id)}` : ''}`;

/** Who a project is for, in words. */
export const audience = (project: Project) => VISIBILITY[project.visibility];

const DAY = 864e5;
/** Days someone has, after being reminded to log activity, before they are marked inactive on the project. */
export const GRACE_DAYS = 3;
/** Reminders sent before this time promised ten more days, and keep them. */
export const SHORTER_GRACE_FROM = '2026-12-22T00:00:00Z';
export const OLD_GRACE_DAYS = 10;

/** Days since this person last wrote in the project's logbook (or since it started, if never). */

export function daysQuiet(project: Project, personId: string, now = new Date(), entries: LogEntry[] = project.log): number {
	return Math.max(0, Math.floor((now.getTime() - new Date(lastWrote(project, personId, entries) + 'T12:00:00Z').getTime()) / DAY));
}
/** The day they last wrote in it, or the day it started. */
export function lastWrote(project: Project, personId: string, entries: LogEntry[] = project.log): string {
	// Coming back to active starts the count again.
	return entries.filter(entry => entry.authorId === personId && (!entry.status || entry.status === 'active') && !entry.hidden).map(entry => entry.date).sort().at(-1) ?? project.createdAt.slice(0, 10);
}

/** A project logs one of two ways. Most are manual: people on it write entries with the hours they took, and
 * are reminded when they go quiet. A few are automatic: the portal counts the hours itself (activity.ts), so
 * nobody logs anything and nobody is reminded to. AISF facilitation is automatic: three hours a session run. An AISF project with
 * roles does both: its sessions are counted, and everything else is logged. */
export const automatic = (project: Project) => project.tool === 'aisf' && !project.parts?.length;
/** Whether the portal counts all of this person's hours on it, so that they are not reminded to log any: someone who only
 * facilitates AISF. */
export const countedFor = (project: Project, personId: string) =>
	automatic(project) || (project.tool === 'aisf' && placesOf(project, personId).join() === 'Facilitator');

/** People on an active project who have gone the reminder interval without an update. Inactive people are left alone,
 * and so is everyone on a project that logs automatically. */
export function overdue(project: Project, now = new Date(), entries: LogEntry[] = project.log): { personId: string; days: number }[] {
	if (project.status !== 'active' || automatic(project)) return [];
	return [...new Set([...project.leadIds, ...project.contributorIds])]
		.filter(personId => !project.inactiveIds.includes(personId) && !countedFor(project, personId))
		.map(personId => ({ personId, days: daysQuiet(project, personId, now, entries) }))
		.filter(row => row.days >= NUDGE_DAYS);
}

// A project gets a symbol that suits it, picked from its name and description.
const ICONS: [RegExp, string][] = [
	[/dinner|lunch|food|snack/i, 'fa-solid fa-utensils'], [/speaker|talk|lecture|seminar/i, 'fa-solid fa-microphone-lines'],
	[/curriculum|reading|syllabus/i, 'fa-solid fa-book-open'], [/facilitat|cohort|fellowship|aisf/i, 'fa-solid fa-comment-dots'],
	[/application|admission|membership|recruit/i, 'fa-solid fa-user-check'], [/meeting|discussion/i, 'fa-solid fa-comments'],
	[/retreat|trek|trip|travel/i, 'fa-solid fa-mountain-sun'], [/workshop|hackathon|sprint/i, 'fa-solid fa-screwdriver-wrench'],
	[/website|portal|software|\bapp\b|code/i, 'fa-solid fa-code'], [/outreach|comms|newsletter|marketing|poster/i, 'fa-solid fa-bullhorn'],
	[/research|paper|experiment/i, 'fa-solid fa-flask'], [/social|party|mixer/i, 'fa-solid fa-champagne-glasses'],
	[/career|advis|mentor/i, 'fa-solid fa-compass'], [/cowork|office|space/i, 'fa-solid fa-mug-saucer'],
	[/policy|governance/i, 'fa-solid fa-scale-balanced'], [/finance|budget|grant|fund/i, 'fa-solid fa-coins']
];
export const PROJECT_ICON = 'fa-solid fa-shapes';
/** The symbols a lead can pick from in a project's settings. */
/** The symbols offered first. */
export const USUAL_ICONS = [...new Set([PROJECT_ICON, ...ICONS.map(([, icon]) => icon)])];
/** Further symbols, to fill a picker six wide and twenty deep. */
export const MORE_ICONS = [
	'rocket', 'lightbulb', 'users', 'microphone', 'globe', 'brain', 'pen', 'calendar', 'handshake', 'chart-simple', 'shield-halved', 'robot',
	'mountain', 'film', 'dice', 'seedling', 'puzzle-piece', 'gavel', 'tower-broadcast', 'trophy', 'flag', 'shirt', 'graduation-cap', 'chalkboard-user',
	'school', 'building-columns', 'landmark', 'book', 'bookmark', 'newspaper', 'pen-nib', 'pencil', 'highlighter', 'clipboard-list', 'list-check', 'folder-open',
	'file-lines', 'envelope', 'paper-plane', 'chart-line', 'chart-pie', 'chart-column', 'magnifying-glass', 'microscope', 'atom', 'dna', 'vial', 'satellite-dish',
	'network-wired', 'server', 'database', 'microchip', 'laptop-code', 'terminal', 'bug', 'diagram-project', 'sitemap', 'gears', 'wrench', 'hammer',
	'toolbox', 'camera', 'video', 'photo-film', 'music', 'headphones', 'palette', 'paintbrush', 'masks-theater', 'gamepad', 'chess', 'chess-knight',
	'football', 'basketball', 'person-running', 'person-hiking', 'bicycle', 'dumbbell', 'pizza-slice', 'burger', 'ice-cream', 'cookie-bite', 'cake-candles', 'martini-glass-citrus',
	'wine-glass', 'beer-mug-empty', 'apple-whole', 'carrot', 'house', 'building', 'city', 'map', 'location-dot', 'earth-americas', 'plane', 'car',
	'bus', 'train-subway', 'ship', 'anchor', 'tent', 'campground', 'tree'
].map(name => `fa-solid fa-${name}`).filter(icon => !USUAL_ICONS.includes(icon));
/** Every symbol on offer, cut to a whole number of rows so the picker is a clean block. */
export const ICON_COLUMNS = 6;
const EVERY = [...USUAL_ICONS, ...MORE_ICONS];
export const PROJECT_ICONS = EVERY.slice(0, Math.floor(EVERY.length / ICON_COLUMNS) * ICON_COLUMNS);
/** The name decides first; the description only if the name gives nothing. */
export const iconFor = (name: string, summary = '') =>
	ICONS.find(([pattern]) => pattern.test(name))?.[1] ?? ICONS.find(([pattern]) => pattern.test(summary))?.[1] ?? PROJECT_ICON;
