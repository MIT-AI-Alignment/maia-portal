// Setting up an account: the steps shown on their own page after sign-in (/portal/setup/). Every step but the
// phone number, and the forecasts once someone says they will finish them later, is required, so the rest of the portal opens once those are done (+layout.svelte sends people here until then).
// Google does not say who has added a calendar, so a calendar step is done only once the person says so.
import { splitDietary } from './dietary.ts';
import { dayKey } from './format.ts';
import { isExample, standing, type Database, type Person } from './model.ts';
import { featureOn } from './features.ts';
import { termName } from './involvement.ts';
import { written } from './profileFields.ts';
import { yearGiven } from './studies.ts';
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

/** Recorded when someone saves About you here. Much of it was filled in from old forms, so even a full one is read over once. */
export const BIO_READ = 'bio:confirmed';

/** What is still missing from About you. All of it is mandatory but allergies; an undergraduate's graduation is their class year until they say otherwise. */
export const aboutGaps = (person: Person): string[] => [
	...(yearGiven(person.year) ? [] : ['year']), ...(person.course.trim() ? [] : ['course']),
	...(splitDietary(person.dietary).choices.length ? [] : ['dietary']), ...(written(person.bio ?? '') ? [] : ['bio'])
];

/** Recorded when someone saves the topics they want to hear about, even none. Asked of everyone once. */
export const TOPICS_PICKED = 'topics:picked';

/** The forecasting round people answer as they set up: the newest one still open, if any. */
export const setupRound = (d: Pick<Database, 'questions' | 'forecasts'>, person: Pick<Person, 'id'>, now = new Date()): Round | undefined => ROUNDS.find(round => progress(d, person, round, now));
/** Recorded when someone is here with other steps to do while a round is open, so the round is theirs to finish too. Whoever had
 * finished setting up before the round was asked for never has it, and is not sent back. */
export const roundAsked = (round: Round) => `forecasts:${round.id}`;

/** Recorded when someone says they will finish the round later. The portal then opens without it, and the step stays there to go on with. */
export const roundLater = (round: Round) => `later:${round.id}`;

/** Recorded once someone is asked for a photo, so the step stays, ticked, when they come back with one and the count never goes down. */
export const PHOTO_ASKED = 'photo:asked';

/** Whether someone is still setting up their account. Topics can be turned on later (features.ts) and a photo was not always required, and being asked for either alone does not make
 * someone who had finished new again, so it does not bring the round with it. */
export const stillNew = (steps: Step[]) => stepsLeft(steps).some(step => !['topics', 'photo', 'forecasts'].includes(step.key));

/** `keepPhoto`: the photo step stays, ticked, for someone who has just done it. Otherwise whoever has a photo is not asked.
 * `slack`: whether the portal can look for a photo at all; the prototype can't, nor for an example account without a stand-in Slack, so there it holds nobody. */
export function setupSteps(d: Pick<Database, 'questions' | 'forecasts'> & Partial<Pick<Database, 'features'>>, person: Person, calendars: { key: string; name: string; addUrl: string }[], topics = featureOn(d, 'topics'), keepPhoto = false, now = new Date(), slack = true): Step[] {
	const dismissed = new Set(person.dismissed ?? []);
	const gaps = aboutGaps(person);
	// Setup used to ask only for a bio and a major. Whoever had finished it then is not sent back for the rest, though the step has no check mark until they fill it in; the setup page clears BIO_READ for whoever had not.
	const before = !gaps.includes('bio') && !gaps.includes('course') && calendars.every(c => dismissed.has(`calendar:${c.key}`));
	const steps: Step[] = [
		{ key: 'about', title: 'About you', done: dismissed.has(BIO_READ) && !gaps.length, action: 'Save', confirm: BIO_READ, optional: dismissed.has(BIO_READ) && before },
		{ key: 'phone', title: 'Phone number', done: !!person.phone, action: 'Save', optional: true },
		...(topics ? [{ key: 'topics', title: 'Topics you’re interested in', done: dismissed.has(TOPICS_PICKED), action: 'Save', confirm: TOPICS_PICKED }] : []),
		// The portal takes photos from Slack, so the step says where to put one. It is done once the portal finds the photo there.
		...(!person.photo || keepPhoto || dismissed.has(PHOTO_ASKED) ? [{ key: 'photo', title: 'Add a profile photo on Slack', done: !!person.photo, action: 'Open Slack', href: 'https://app.slack.com/client', optional: !slack || (isExample(person.id) && !settingUp(person.id)) }] : []),
		...calendars.map((c): Step => ({ key: `calendar-${c.key}`, title: `${c.name} on your Google Calendar`, done: dismissed.has(`calendar:${c.key}`), action: 'Add', href: c.addUrl, confirm: `calendar:${c.key}` }))
	];
	const round = setupRound(d, person, now);
	if (!round || !(dismissed.has(roundAsked(round)) || stillNew(steps))) return steps;
	const { done, total } = progress(d, person, round, now)!;
	return [...steps, { key: 'forecasts', title: `${round.name} forecasts`, done: done >= total, action: done ? 'Continue' : 'Start', optional: dismissed.has(roundLater(round)) }];
}

/** The steps still holding someone on the setup page. */
export const stepsLeft = (steps: Step[]) => steps.filter(step => !step.done && !step.optional);

/** Forecasts come last: they open once nothing else is left, so whoever shows up among the forecasters has a photo and a bio. */
export const roundOpens = (steps: Step[]) => stepsLeft(steps).every(step => step.key === 'forecasts');

/** How far along someone is, from 0 to 1, for the bar over the steps: it is full exactly when nothing holds them any more. Every step has an equal part
 * of it, and `parts` says how much of a step still open is filled in. One put off counts as full, so the bar never goes back. */
export function setupFilled(steps: Step[], parts: Record<string, number> = {}) {
	const counted = steps.filter(step => !step.optional || ['about', 'forecasts'].includes(step.key));
	return counted.length ? counted.reduce((sum, step) => sum + (step.done || step.optional ? 1 : parts[step.key] ?? 0), 0) / counted.length : 1;
}

/** How setup greets someone and what it ends with. `new` members are welcomed and told at the end that they are confirmed as one, someone in their first
 * program at MAIA (`first`) is welcomed, and everyone else is welcomed back. `soon`: active members are also told, until February 2027, to look out for January's announcements. */
export type Ending = { kind: 'new' | 'first' | 'back'; soon: boolean };
export function ending(person: Person, now = new Date()): Ending {
	const today = dayKey(now);
	// Accepted at the end of a term, someone is a member from the next, so that is the term a new member's roles all belong to.
	const { term, start } = memberTerm(today);
	const active = standing(person) === 'active';
	if (person.role === 'fellow' && active && !person.history?.length && person.joined >= start) return { kind: 'first', soon: false };
	// Nobody is told they are a member while their own application is still waiting (its decision email has not gone out)
	// or was only ever declined, whatever the roster says. The applicant is not sent the application, so view.ts says which it is.
	const member = person.role === 'member' && active && !!person.confirmed;
	const held = Object.values(person.terms ?? {}).flat();
	return { kind: member && held.length && held.every(one => one === termName(term)) ? 'new' : 'back', soon: member && today < '2027-02-01' };
}

/** The example accounts for going through setup, new or returning: each starts it again every time it is opened, and has a stand-in for Slack. */
export const settingUp = (id: string | null | undefined): boolean => !!id && ['example-newcomer', 'example-returning-member', 'example-returning-organizer'].includes(id);

/** Where to go once set up: the portal page someone was on their way to, or home. */
export const afterSetup = (next: string | null) => (next && /^\/portal\/(?!setup)/.test(next) ? next : '/portal/');
