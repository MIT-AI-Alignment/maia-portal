// What fellows, members and affiliates have on the portal (David, 23 Dec 2026): Home, the Forum's forecasting rounds, their account
// with their own history, and AISF for whoever took part in it. Events and Community are grayed out until they open, Programs is not shown, and a page
// that isn't open leads to home. Projects opens on a page that says it will open soon.
// Organizers and exec keep everything else, but member meetings are for exec alone for now. The Forum's posts and polls are open to exec alone for now, and the questions members ask one
// at a time to nobody.
import { can, isAffiliate, runsOperations, standing, type Person, type Question } from './model.ts';

/** The one switch: whether fellows, members and affiliates can browse projects, read their updates and offer to help. While this is false they are
 * sent no projects at all. Set to true, the Projects page lists them, with Ask to join opening the Help with MAIA form. */
export const PROJECTS_OPEN: boolean = false;
/** What people are told wherever something isn't open to them yet (David's words). */
export const OPENS_SOON = 'This will open soon. Be on the lookout for announcements on Slack.';

/** Set to true to bring back the forecasting questions members ask one at a time, beside the sets everyone answers.
 * Nobody is sent what others forecast (`sealed`, rounds.ts), so their leaderboard would first have to be worked out on the server. */
export const MEMBER_QUESTIONS: boolean = false;
/** What Home reads: the database without the questions that show nowhere. */
export const withoutLoose = <T extends { questions: Question[] }>(d: T): T => (MEMBER_QUESTIONS ? d : { ...d, questions: d.questions.filter(q => q.round) });

/** Closed with everything under them, except the Forum's own page, which shows these people the forecasting rounds. */
export const NOT_OPEN = ['/portal/forum/', '/portal/people/', '/portal/meet/', '/portal/programs/'];
const ROUNDS_PAGE = '/portal/forum/';
const PROJECTS_PAGE = '/portal/projects/';

/** Organizers and exec, and whoever runs Operations. A past organizer, shown as an affiliate or alum, is not one. */
export const insider = (person: Person | undefined | null): boolean =>
	!!person && (runsOperations(person) || (can(person.role, 'register') && !isAffiliate(person.role, standing(person)) && standing(person) !== 'alum'));

/** Set to true to bring back the rest of the forms in Account for fellows, members and affiliates (David, 23 Dec 2026). While false they have
 * only `FORMS_KEPT`; the others are not listed and their pages are closed, the spring check-in included. Help with MAIA opens with projects instead. */
export const FORMS_OPEN: boolean = false;
const FORMS_KEPT = ['support', 'feedback'];
/** Whether a form (its id in portalForms.ts) is open to them. */
export const formOpenOutside = (form: string) => FORMS_KEPT.includes(form) || (form === 'organizing' ? PROJECTS_OPEN : FORMS_OPEN);
export const formClosed = (person: Person | undefined | null, form: string) => notOpenFor(person) && !formOpenOutside(form);

/** Set to true to link fellows, members and affiliates to the handbook (David, 23 Dec 2026: not yet). */
export const HANDBOOK_OPEN: boolean = false;
/** Whether someone is shown links to the handbook, anywhere in the portal. */
export const handbookOpen = (person: Person | undefined | null) => HANDBOOK_OPEN || insider(person);

/** Set to true to bring back the Events page for fellows, members and affiliates (David, 23 Dec 2026: grayed out for now). Home has their
 * upcoming events, with the way to sign up. Whoever takes attendance at an event still opens its check-in. */
export const EVENTS_OPEN: boolean = false;
export const eventsOpen = (person: Person | undefined | null) => EVENTS_OPEN || insider(person);
const EVENTS_PAGE = '/portal/events/';

/** Set to true to show member meetings to active members, organizers and Operations again (David, 24 Dec 2026: exec only for now). While
 * false nobody else is sent them, reminded of them, or able to add, change or sign up for one (`withoutMeetings`, meetings.ts). */
export const MEETINGS_OPEN: boolean = false;
export const meetingsOpen = (person: Person | undefined | null) => MEETINGS_OPEN || can(person?.role, 'approvals');
const MEETINGS_PAGE = '/portal/meetings/';

export const notOpenFor = (person: Person | undefined | null) => !!person && !insider(person);

/** Whether someone has the Forum's posts and polls. For everyone else those tabs are grayed out. */
export const postsOpen = (person: Person | undefined | null) => can(person?.role, 'approvals');

/** Whether an address in the portal is closed to someone. It may have a query, which matters only for an event's check-in. */
export function notOpen(person: Person | undefined | null, href: string): boolean {
	const [path, query = ''] = href.split('#')[0].split('?');
	if (`${path}/`.startsWith(EVENTS_PAGE)) return !!person && !eventsOpen(person) && new URLSearchParams(query).get('tab') !== 'checkin';
	if (`${path}/`.startsWith(MEETINGS_PAGE) && person && !meetingsOpen(person)) return true;
	return (!!person && !postsOpen(person) && path.startsWith(ROUNDS_PAGE) && path !== ROUNDS_PAGE) ||
	(notOpenFor(person) && path !== ROUNDS_PAGE && path !== ROUNDS_PAGE.slice(0, -1) && (NOT_OPEN.some(prefix => path === prefix.slice(0, -1) || path.startsWith(prefix)) || (path.startsWith(PROJECTS_PAGE) && path !== PROJECTS_PAGE)));
}
