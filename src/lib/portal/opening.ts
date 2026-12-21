// Pages that aren't open yet to fellows and members (Dec 2026): Forum (with forecasts) and
// Community (directory and meetups). The sidebar shows them grayed out, and opening one by
// its address goes to the dashboard. Organizers and exec keep them.
import { ROLES, type Role } from './model.ts';

export const NOT_OPEN = ['/portal/forum/', '/portal/forecasts/', '/portal/people/', '/portal/meet/'];

export const notOpenFor = (role: Role | undefined) => !!role && ROLES[role].rank < ROLES.organizer.rank;

export const notOpen = (role: Role | undefined, path: string) =>
	notOpenFor(role) && NOT_OPEN.some(prefix => path === prefix.slice(0, -1) || path.startsWith(prefix));
