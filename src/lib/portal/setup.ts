// Setting up an account: the steps shown on their own page after sign-in (/portal/setup/), kept off the
// home page. Someone who picks Later is not shown it again for a week; it comes back while a step is open.
// Google does not say who has added a calendar, so a calendar step is done only once the person says so.
import { COURSES } from './courses.ts';
import { dayKey } from './format.ts';
import type { Database, Person } from './model.ts';

export type Step = {
	key: string;
	title: string;
	done: boolean;
	action: string;
	href: string;
	/** Opens outside the portal (Google Calendar). */
	external?: boolean;
	/** The notice key that marks it done, for steps the portal cannot check (adding a calendar). */
	confirm?: string;
	/** Asks for an address on the page itself, filled with this, and is done once the person confirms it. */
	email?: string;
	/** A calendar id to paste into Google's Subscribe to calendar, for calendars a link can't add. */
	subscribeId?: string;
};

const SNOOZE_DAYS = 7;

export function setupSteps(d: Database, person: Person, calendars: { key: string; name: string; addUrl: string; subscribeId?: string }[]): Step[] {
	const dismissed = new Set(person.dismissed ?? []);
	return [
		// The portal takes photos from Slack, so the step says where to put one.
		{ key: 'photo', title: 'Add a profile photo on Slack', done: !!person.photo, action: 'Open Slack', href: 'https://app.slack.com/client', external: true },
		{ key: 'major', title: 'Your major', done: person.course.split(', ').some(code => Object.hasOwn(COURSES, code)), action: 'Add', href: '/portal/account/' },
		{ key: 'bio', title: 'A short bio', done: !!person.bio?.trim(), action: 'Write', href: '/portal/account/' },
		{ key: 'phone', title: 'Phone number', done: !!person.phone, action: 'Add', href: '/portal/account/#contact' },
		// Where session invites go, confirmed on purpose before the calendars, even when it is the sign-in address.
		{ key: 'invites', title: 'Calendar invites go to', done: dismissed.has('calendar:invites'), action: 'Confirm', href: '/portal/account/#invites', confirm: 'calendar:invites', email: person.inviteEmail || person.email },
		...calendars.map((c): Step => ({ key: `calendar-${c.key}`, title: `${c.name} on your Google Calendar`, done: dismissed.has(`calendar:${c.key}`), action: 'Add', href: c.addUrl, external: true, confirm: `calendar:${c.key}`, subscribeId: c.subscribeId })),
	];
}

/** The notice key that records a Later on this day. */
export const laterKey = (now = new Date()) => `setup:${dayKey(now)}`;

/** Whether the setup page waits: they picked Later in the last week. */
export function snoozed(person: Person, now = new Date()): boolean {
	const since = dayKey(new Date(now.getTime() - (SNOOZE_DAYS - 1) * 864e5));
	return (person.dismissed ?? []).some(key => key.startsWith('setup:') && key.slice(6) >= since);
}
