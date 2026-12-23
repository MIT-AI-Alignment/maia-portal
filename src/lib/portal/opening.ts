// What isn't open yet. For everyone (David, 23 Dec 2026): the Forum's posts, polls and members' own questions, which leaves
// the forecasting rounds. For fellows and members: Community (directory and meetups). The sidebar shows a closed page
// grayed out, the Forum grays its tabs, and opening a closed page by its address goes to home.
import { ROLES, type Role } from './model.ts';

/** Set to true to bring posts, polls and members' questions back, for organizers and exec. */
const WHOLE_FORUM: boolean = false;
export const NOT_OPEN = ['/portal/people/', '/portal/meet/'];
const FORUM = '/portal/forum/';

export const notOpenFor = (role: Role | undefined) => !!role && ROLES[role].rank < ROLES.organizer.rank;
/** Whether someone has the Forum's posts, polls and members' questions, and not the rounds alone. */
export const wholeForum = (role: Role | undefined) => WHOLE_FORUM && !!role && !notOpenFor(role);

export const notOpen = (role: Role | undefined, path: string) =>
	(!!role && !wholeForum(role) && path.startsWith(FORUM) && path !== FORUM) ||
	(notOpenFor(role) && NOT_OPEN.some(prefix => path === prefix.slice(0, -1) || path.startsWith(prefix)));
