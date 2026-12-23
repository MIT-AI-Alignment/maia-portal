// Setting up an account: the steps shown on their own page after sign-in (/portal/setup/). Every step but the
// phone number, and the forecasts once someone says they will finish them later, is required, so the rest of the portal opens once those are done (+layout.svelte sends people here until then).
// Google does not say who has added a calendar, so a calendar step is done only once the person says so.
import { COURSES } from './courses.ts';
import { dayKey } from './format.ts';
import { termName } from './involvement.ts';
import { standing, type Database, type Person } from './model.ts';
import { featureOn } from './features.ts';
import { memberTerm } from './reviewCycle.ts';
import { ROUNDS, progress, type Round } from './rounds.ts';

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

/** Recorded when someone goes on without a photo, offered only when the portal cannot take theirs from Slack: no account there is theirs, or Slack does not answer. */
export const NO_PHOTO = 'photo:unavailable';
/** Recorded when someone saves their bio here. Many were filled in from old forms, so even a written one is read over once. */
export const BIO_READ = 'bio:confirmed';

/** Recorded when someone saves the topics they want to hear about, even none. Asked of everyone once. */
export const TOPICS_PICKED = 'topics:picked';

/** The forecasting round people answer as they set up: the newest one still open, if any. */
export const setupRound = (d: Pick<Database, 'questions' | 'forecasts'>, person: Pick<Person, 'id'>, now = new Date()): Round | undefined => ROUNDS.find(round => progress(d, person, round, now));
/** Recorded when someone is here with other steps to do while a round is open, so the round is theirs to finish too. Whoever had
 * finished setting up before the round was asked for never has it, and is not sent back. */
export const roundAsked = (round: Round) => `forecasts:${round.id}`;

/** Recorded when someone says they will finish the round later. The portal then opens without it, and the step stays there to go on with. */
export const roundLater = (round: Round) => `later:${round.id}`;

/** Whether someone is still setting up their account. Topics can be turned on later (features.ts), and being asked for them alone does not make
 * someone who had finished new again, so it does not bring the round with it. */
export const stillNew = (steps: Step[]) => stepsLeft(steps).some(step => step.key !== 'topics' && step.key !== 'forecasts');

/** `keepPhoto`: the photo step stays, ticked, for someone who has just done it. Otherwise whoever has a photo is not asked. */
export function setupSteps(d: Pick<Database, 'questions' | 'forecasts'> & Partial<Pick<Database, 'features'>>, person: Person, calendars: { key: string; name: string; addUrl: string }[], topics = featureOn(d, 'topics'), keepPhoto = false, now = new Date()): Step[] {
	const dismissed = new Set(person.dismissed ?? []);
	const steps: Step[] = [
		{ key: 'bio', title: 'Your bio', done: !!person.bio?.trim() && dismissed.has(BIO_READ), action: 'Save', confirm: BIO_READ },
		{ key: 'major', title: 'Your major', done: person.course.split(', ').some(code => Object.hasOwn(COURSES, code)), action: 'Save' },
		{ key: 'phone', title: 'Phone number', done: !!person.phone, action: 'Save', optional: true },
		...(topics ? [{ key: 'topics', title: 'Topics you’re interested in', done: dismissed.has(TOPICS_PICKED), action: 'Save', confirm: TOPICS_PICKED }] : []),
		// The portal takes photos from Slack, so the step says where to put one. It is done once the portal finds the photo there.
		...(!person.photo || keepPhoto ? [{ key: 'photo', title: 'Add a profile photo on Slack', done: !!person.photo || dismissed.has(NO_PHOTO), action: 'Open Slack', href: 'https://app.slack.com/client' }] : []),
		...calendars.map((c): Step => ({ key: `calendar-${c.key}`, title: `${c.name} on your Google Calendar`, done: dismissed.has(`calendar:${c.key}`), action: 'Add', href: c.addUrl, confirm: `calendar:${c.key}` }))
	];
	const round = setupRound(d, person, now);
	if (!round || !(dismissed.has(roundAsked(round)) || stillNew(steps))) return steps;
	const { done, total } = progress(d, person, round, now)!;
	return [...steps, { key: 'forecasts', title: `${round.name} forecasts`, done: done >= total, action: done ? 'Continue' : 'Start', optional: dismissed.has(roundLater(round)) }];
}

/** The steps still holding someone on the setup page. */
export const stepsLeft = (steps: Step[]) => steps.filter(step => !step.done && !step.optional);

/** What an active member is told once they finish: that they are confirmed as one and, when it is their first, the term they
 * start in ("Spring 2027"). Null for everyone else, who goes straight to the portal, and for anyone whose own application still
 * reads as pending: its decision email has not gone out, so the portal does not say it first. */
export function confirmation(d: Pick<Database, 'membership'>, person: Person, now = new Date()): { firstTerm?: string } | null {
	if (person.role !== 'member' || standing(person) !== 'active' || d.membership.some(m => m.personId === person.id && m.status === 'pending')) return null;
	const term = termName(memberTerm(dayKey(now)).term);
	const held = person.terms?.member ?? [];
	return { firstTerm: held.length && held.every(one => one === term) ? term : undefined };
}

/** Where to go once set up: the portal page someone was on their way to, or home. */
export const afterSetup = (next: string | null) => (next && /^\/portal\/(?!setup)/.test(next) ? next : '/portal/');
