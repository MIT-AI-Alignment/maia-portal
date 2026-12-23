// What fellows, members and affiliates have on the portal (David, 23 Dec 2026): Home, Events, the Forum's forecasting rounds, their account
// with their own history, and AISF for whoever took part in it. Community is grayed out until it opens, Programs is not shown, and a page
// that isn't open leads to home. Projects opens on a page that says it will open soon.
// Organizers and exec keep everything but the Forum's posts, polls and members' questions, which are closed to everyone for now.
import { can, isAffiliate, runsOperations, standing, type Person } from './model.ts';

/** The one switch: whether fellows, members and affiliates can browse projects, read their updates and offer to help. While this is false they are
 * sent no projects at all. Set to true, the Projects page lists them, with Ask to join opening the Help with MAIA form. */
export const PROJECTS_OPEN: boolean = false;
/** What stands in for the offer to help until then. */
export const HELP_SOON = 'This will open soon. Be on the lookout for messages on Slack.';

/** Set to true to bring the Forum's posts, polls and members' questions back for organizers and exec. Until then its page has the
 * forecasting rounds, with the other tabs grayed out. */
const WHOLE_FORUM: boolean = false;

/** Closed with everything under them, except the Forum's own page, which shows these people the forecasting rounds. */
export const NOT_OPEN = ['/portal/forum/', '/portal/people/', '/portal/meet/', '/portal/programs/'];
const ROUNDS_PAGE = '/portal/forum/';
const PROJECTS_PAGE = '/portal/projects/';

/** Organizers and exec, and whoever runs Operations. A past organizer, shown as an affiliate or alum, is not one. */
export const insider = (person: Person | undefined | null): boolean =>
	!!person && (runsOperations(person) || (can(person.role, 'register') && !isAffiliate(person.role, standing(person)) && standing(person) !== 'alum'));

/** The Help with MAIA form is closed to them along with projects. */
export const formClosed = (person: Person | undefined | null, form: string) => form === 'organizing' && !PROJECTS_OPEN && notOpenFor(person);

export const notOpenFor = (person: Person | undefined | null) => !!person && !insider(person);

/** Whether someone has the Forum's posts, polls and members' questions, and not the rounds alone. */
export const wholeForum = (person: Person | undefined | null) => WHOLE_FORUM && insider(person);

export const notOpen = (person: Person | undefined | null, path: string) =>
	(!!person && !wholeForum(person) && path.startsWith(ROUNDS_PAGE) && path !== ROUNDS_PAGE) ||
	(notOpenFor(person) && path !== ROUNDS_PAGE && path !== ROUNDS_PAGE.slice(0, -1) && (NOT_OPEN.some(prefix => path === prefix.slice(0, -1) || path.startsWith(prefix)) || (path.startsWith(PROJECTS_PAGE) && path !== PROJECTS_PAGE)));
