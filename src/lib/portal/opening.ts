// What isn't open yet to fellows and members (Dec 2026): the Forum's posts, polls and members' own questions, and
// Community (directory and meetups). On the Forum they have the forecasting rounds (David, 22 Dec 2026), and their
// sidebar calls it Forecasts. The sidebar shows the rest grayed out, and opening one by its address goes to home.
// Organizers and exec keep everything.
import { ROLES, type Role } from './model.ts';

/** Closed with everything under them, except the Forum's own page, which shows these people the rounds alone. */
export const NOT_OPEN = ['/portal/forum/', '/portal/people/', '/portal/meet/'];
const ROUNDS_PAGE = '/portal/forum/';

export const notOpenFor = (role: Role | undefined) => !!role && ROLES[role].rank < ROLES.organizer.rank;

export const notOpen = (role: Role | undefined, path: string) =>
	notOpenFor(role) && path !== ROUNDS_PAGE && path !== ROUNDS_PAGE.slice(0, -1) && NOT_OPEN.some(prefix => path === prefix.slice(0, -1) || path.startsWith(prefix));
