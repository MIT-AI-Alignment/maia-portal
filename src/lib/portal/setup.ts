// Setting up an account: the steps shown on their own page after sign-in (/portal/setup/). Every step but the
// phone number is required, so the rest of the portal opens once those are done (+layout.svelte sends people here until then).
// Google does not say who has added a calendar, so a calendar step is done only once the person says so.
import { COURSES } from './courses.ts';
import type { Database, Person } from './model.ts';

export type Step = {
	key: string;
	title: string;
	done: boolean;
	action: string;
	/** Asked for, but the portal opens without it. */
	optional?: boolean;
	/** Where the step is done, when that is outside the portal (Slack, Google Calendar). Otherwise the page asks for it itself. */
	href?: string;
	/** The notice key that marks it done, for what the portal cannot tell on its own. */
	confirm?: string;
};

/** Recorded when the portal cannot take someone's photo from Slack: no account there is theirs, or Slack is not connected. */
export const NO_PHOTO = 'photo:unavailable';
/** Recorded when someone saves their bio here. Many were filled in from old forms, so even a written one is read over once. */
export const BIO_READ = 'bio:confirmed';

/** Recorded when someone saves the topics they want to hear about, even none. Asked of everyone once. */
export const TOPICS_PICKED = 'topics:picked';

export function setupSteps(_d: Database, person: Person, calendars: { key: string; name: string; addUrl: string }[]): Step[] {
	const dismissed = new Set(person.dismissed ?? []);
	return [
		{ key: 'bio', title: 'Your bio', done: !!person.bio?.trim() && dismissed.has(BIO_READ), action: 'Save', confirm: BIO_READ },
		{ key: 'major', title: 'Your major', done: person.course.split(', ').some(code => Object.hasOwn(COURSES, code)), action: 'Save' },
		{ key: 'phone', title: 'Phone number', done: !!person.phone, action: 'Save', optional: true },
		{ key: 'topics', title: 'Topics you’re interested in', done: dismissed.has(TOPICS_PICKED), action: 'Save', confirm: TOPICS_PICKED },
		// The portal takes photos from Slack, so the step says where to put one.
		{ key: 'photo', title: 'Add a profile photo on Slack', done: !!person.photo || dismissed.has(NO_PHOTO), action: 'Open Slack', href: 'https://app.slack.com/client' },
		// Where session invites go, confirmed on purpose before the calendars, even when it is the sign-in address.
		{ key: 'invites', title: 'Calendar invites go to', done: dismissed.has('calendar:invites'), action: 'Confirm', confirm: 'calendar:invites' },
		...calendars.map((c): Step => ({ key: `calendar-${c.key}`, title: `${c.name} on your Google Calendar`, done: dismissed.has(`calendar:${c.key}`), action: 'Add', href: c.addUrl, confirm: `calendar:${c.key}` }))
	];
}

/** The steps still holding someone on the setup page. */
export const stepsLeft = (steps: Step[]) => steps.filter(step => !step.done && !step.optional);

/** Where to go once set up: the portal page someone was on their way to, or home. */
export const afterSetup = (next: string | null) => (next && /^\/portal\/(?!setup)/.test(next) ? next : '/portal/');
