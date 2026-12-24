// Atlas, MAIA's reminder bot: what each person should be reminded of right now. Pure, like the
// rest of the portal's rules, so the server can send it on Slack and by email today and a phone app could
// send the same reminders as push notifications later. Sending is in server/portal/atlas.ts.
//
// Two kinds of reminder:
//  - the day before: an AISF session you facilitate, cover or attend, and a member meeting you
//    signed up for (or, with no sign-ups and no topics, every active member). A meeting with topics is
//    announced to the active members who picked one of them (Person.interests), with where to register, while Topics is on in Admin > Features;
//  - what the portal is waiting on you for (notices.ts): the weekly form, logging project hours,
//    requests to review, one-on-ones. New projects are left for a channel post;
//  - a session that needs cover, to the other facilitators who could take it; that someone took it, to whoever
//    asked; and, the day before with nobody yet, to the AISF directors;
//  - a make-up once it is arranged, and being marked absent while another cohort still meets that week;
//  - the week's attendance, to the AISF directors, once its last session is a day past;
//  - a seat that opened for someone on a member meeting's waiting list;
//  - how many came, to whoever added an event, once it is over;
//  - to add their photos to MAIA's drive, to the people who ran an event, once it is over;
//  - a facilitator's fellows who applied for membership and are waiting on their feedback: one list, at most once a day,
//    when an application has come in since the last one;
//  - news: being added to a project, a fellow placed in a cohort;
//  - the week's note for exec, on Monday: applications and proposals waiting, sessions without cover, new members.
// Where one press can settle a reminder (I can run it, I'll cover it, Mark myself inactive, Accept), its button
// carries what to do (`do`), and Slack does it without opening the portal.
// Every reminder names the page that deals with it (`action`, `href`), and at most one other (`also`):
// Slack shows them as buttons.
// Each reminder has a key, and the server sends a key once.
import { WEEKS, WEEK_TOPICS, attended, movement, sessionOf } from './aisf.ts';
import { running } from './activity.ts';
import { isMeeting, seesMeetings, showsMeeting } from './meetings.ts';
import { featureOn } from './features.ts';
import { TOPICS } from './topics.ts';
import { organizersOf, photoFolder, seats, sectionPlace, signupOf, takesPhotos } from './events.ts';
import { insider } from './opening.ts';
import { aboutThanks, notices, type Deed } from './notices.ts';
import { can, directsAisf, isExample, type Database, type NoticeKind, type Person, type PortalEvent } from './model.ts';

export type Reminder = {
	key: string; personId: string; kind: NoticeKind; text: string;
	/** Small print, only where there is some that matters: who else is coming, fellows joining from elsewhere.
	 * Slack shows it small and grey. Most reminders say everything in `text`. */
	note?: string;
	/** The page that deals with it (a portal path, or a full address outside it), and what its button says. */
	href: string; action: string;
	/** A second thing the person may want instead, such as saying they cannot come. */
	also?: { action: string; href: string; do?: Deed };
	/** What the first button does when pressed in Slack, where one press can settle it (see `Deed`). Without it,
	 * and wherever Slack cannot reach the portal, the button opens `href`. */
	do?: Deed;
	/** What its heart button in Slack hearts (hearts.ts). */
	heart?: string;
	/** How many had hearted it already when this was worked out. */
	hearts?: number;
	/** Set where the person is asked to do something, with when the chance runs out (see notices.ts): the sender
	 * keeps when it asked and when it was done (promptness.ts). */
	ask?: string;
	until?: string;
	/** The same, for a message that asks for several things: each is kept on its own. */
	asks?: string[];
	/** News of something that happened (approved, added to a project), not of something coming. The first run
	 * that knows a kind of news (`NEWS`) records what is already true without sending it. */
	news?: true;
	/** Kept only as a record, never sent: that someone was waiting for a seat, so a later run can tell them they have one. */
	silent?: true;
	/** Sent to anyone who may sign in, even while the portal holds its other messages to a few people (gate.ts). */
	open?: true;
	/** What one person wrote to another, not a reminder: a message of its own, to anyone on the roster even while reminders are
	 * off (gate.ts), on Slack and never by email (David, 24 Dec 2026). */
	personal?: true;
};
/** The kinds of news, by the start of their keys. */
export const NEWS = ['member', 'joined', 'thanks', 'welcome'];

/** Where the name comes from. Shown on the account page to whoever opens it. */
export const WHY_ATLAS = 'In Greek mythology, Maia is the daughter of Atlas, the Titan who holds up the sky.';

/** A person inside a reminder's words, by id: the sender puts their name there, linked to their Slack account
 * where it can (`named`). */
const who = (id: string) => `@[${id}]`;
/** Up to three people by name, and how many more. */
const listed = (ids: string[]) => {
	const shown = ids.slice(0, 3).map(who);
	const rest = ids.length - shown.length;
	const all = rest ? [...shown, `${rest} ${rest === 1 ? 'other' : 'others'}`] : shown;
	return all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all[all.length - 1]}` : all[0] ?? '';
};
/** "a", "a and b", "a, b and c". */
const list = (words: string[]) => (words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}` : words[0] ?? '');
/** A reminder's words with each person written out by `name`. */
export const named = (words: string, name: (id: string) => string) => words.replace(/@\[([^\]]+)\]/g, (_, id) => name(id));
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const topic = (week: number) => (WEEK_TOPICS[week] ? `week ${week}, ${WEEK_TOPICS[week]}` : `week ${week}`);

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const at = (iso: string) =>
	new Intl.DateTimeFormat('en-US', { weekday: 'long', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }).format(new Date(iso));
/** A day and time further off than tomorrow: "Thursday, September 10 at 7:00 PM". */
const on = (iso: string) =>
	new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }).format(new Date(iso));
const weekday = (now: Date) => new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'America/New_York' }).format(now);
const day = (now: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(now);
/** The week of the year, so a standing nudge (log your hours) comes at most once a week. */
/** The board where facilitators say they are away, ask for cover and offer it, opened on a week. */
const board = (week: number) => `/portal/aisf/?view=attendance&tab=facilitators&week=${week}`;
const weekOf = (now: Date) => Math.floor(now.getTime() / (7 * DAY));

/** `seen` gives what one person may see (the server's view.ts), so their to-do list is worked out, and worded,
 * from only that. `calendar` is the events on MAIA's public calendar, which are not in the database. */
export function reminders(d: Database, now = new Date(), seen: (person: Person) => Database = () => d, sent: ReadonlySet<string> = new Set(), calendar: PortalEvent[] = [], byInterest = featureOn(d, 'topics')): Reminder[] {
	const people = new Map(d.people.filter(p => !isExample(p.id)).map(p => [p.id, p]));
	const out: Reminder[] = [];
	/** `about` is the event a reminder is about, which goes only to people who may be shown it. */
	const add = (person: Person | undefined, reminder: Omit<Reminder, 'personId'>, about?: PortalEvent) => {
		if (person && (!about || showsMeeting(about, person))) out.push({ ...reminder, personId: person.id });
	};
	const soon = (start: string) => {
		const ahead = new Date(start).getTime() - now.getTime();
		return ahead > 0 && ahead <= DAY;
	};

	// AISF sessions in the next 24 hours.
	for (const cohort of d.cohorts) {
		if (isExample(cohort.id)) continue;
		for (const week of WEEKS) {
			const session = sessionOf(d, cohort.id, week);
			if (!session || !soon(session.start)) continue;
			const where = session.location ? ` in ${session.location}` : '';
			const moves = movement(d, cohort.id, week);
			const away = new Set(moves.elsewhere.map(s => s.personId));
			const fellows = [...d.people.filter(p => p.cohortId === cohort.id && !away.has(p.id)).map(p => p.id), ...moves.joining.map(s => s.personId)];
			const runners = running(cohort, week);
			for (const id of runners) {
				const covering = !cohort.facilitatorIds.includes(id);
				const others = runners.filter(other => other !== id);
				add(people.get(id), {
					key: `session:${cohort.id}:${week}:${id}`, kind: 'sessions', href: `/portal/aisf/?view=attendance&week=${week}`, action: 'Take attendance',
					also: { action: 'I can’t make it', href: board(week) },
					text: `Tomorrow you are ${covering ? 'covering' : 'facilitating'} AISF cohort ${cohort.id}${others.length ? ` with ${listed(others)}` : ''}: ${topic(week)}, ${at(session.start)}${where}. ${count(fellows.length, 'fellow')} expected.`,
					note: moves.joining.length ? `${count(moves.joining.length, 'fellow')} from another cohort ${moves.joining.length === 1 ? 'is' : 'are'} joining to make up the week.` : undefined
				});
			}
			for (const id of fellows) {
				add(people.get(id), {
					key: `session:${cohort.id}:${week}:${id}`, kind: 'sessions', href: '/portal/account/', action: 'Show my check-in code',
					also: { action: 'Schedule a make-up', href: '/portal/aisf/' },
					text: `Your AISF session is tomorrow: ${topic(week)}, ${at(session.start)}${where}${runners.length ? `, with ${listed(runners)}` : ''}.`
				});
			}
		}
	}

	// Sessions in the coming week whose facilitator asked for cover and nobody has taken it: one message to each
	// person who could (they run AISF, are not in that cohort and have no session of their own at that time).
	const facilitators = new Set(d.cohorts.filter(c => !isExample(c.id)).flatMap(c => c.facilitatorIds));
	for (const cohort of d.cohorts) {
		if (isExample(cohort.id)) continue;
		for (const week of new Set((cohort.away ?? []).filter(item => item.cover).map(item => item.week))) {
			const session = sessionOf(d, cohort.id, week);
			const ahead = session ? new Date(session.start).getTime() - now.getTime() : 0;
			const asking = (cohort.away ?? []).filter(item => item.week === week && item.cover).map(item => item.personId);
			const asked = asking.length;

			const covering = (cohort.covers ?? []).filter(item => item.week === week).map(item => item.personId);
			if (ahead <= 0 || ahead > 7 * DAY || covering.length >= asked) continue;
			const runners = running(cohort, week);
			const place = `${topic(week)}, ${at(session.start)}${session.location ? ` in ${session.location}` : ''}`;
			// The day before and still nobody: the directors hear.
			if (ahead <= DAY) {
				for (const person of people.values()) {
					if (!directsAisf(d, person) || asking.includes(person.id)) continue;
					add(person, {
						key: `uncovered:${cohort.id}:${week}:${person.id}`, kind: 'requests', href: board(week), action: 'Open the board',
						text: `Cohort ${cohort.id} still has no cover for tomorrow: ${place}. ${listed(asking)} can’t make it${runners.length ? `, so ${listed(runners)} ${runners.length === 1 ? 'is running it alone' : 'are running it'}` : ' and nobody else is running it'}.`
					});
				}
			}
			const busy = new Set(d.cohorts.filter(c => c.id !== cohort.id && sessionOf(d, c.id, week)?.start === session.start).flatMap(c => running(c, week)));
			for (const id of facilitators) {
				if (cohort.facilitatorIds.includes(id) || covering.includes(id) || busy.has(id)) continue;
				add(people.get(id), {
					key: `cover:${cohort.id}:${week}:${id}`, kind: 'requests', href: board(week), action: 'I’ll cover it',
					do: { name: 'coverSession', args: [cohort.id, week, true], done: 'You are covering this session.', then: { action: 'Open the board', href: board(week) } },
					text: `AISF cohort ${cohort.id} needs cover: ${topic(week)}, ${at(session.start)}${session.location ? ` in ${session.location}` : ''}. ${listed(asking)} can’t make it.`
				});
			}
		}
	}

	// Someone took a session: whoever asked for cover hears who.
	for (const cohort of d.cohorts) {
		if (isExample(cohort.id)) continue;
		for (const cover of cohort.covers ?? []) {
			const session = sessionOf(d, cohort.id, cover.week);
			if (!session || new Date(session.start).getTime() <= now.getTime()) continue;
			for (const item of (cohort.away ?? []).filter(item => item.week === cover.week && item.cover)) {
				add(people.get(item.personId), {
					key: `covered:${cohort.id}:${cover.week}:${cover.personId}:${item.personId}`, kind: 'sessions', href: board(cover.week), action: 'Open the board',
					text: `${who(cover.personId)} is covering cohort ${cohort.id} for you: week ${cover.week}, ${at(session.start)}.`
				});
			}
		}
	}

	// A make-up that is arranged: where and when, since it is not the fellow's usual session.
	for (const move of d.switches) {
		const cohort = d.cohorts.find(c => c.id === move.to);
		if (move.kind !== 'makeup' || move.status !== 'approved' || !move.week || move.from === move.to || !cohort || isExample(cohort.id)) continue;
		const session = sessionOf(d, cohort.id, move.week);
		if (!session || new Date(session.start).getTime() <= now.getTime()) continue;
		const runners = running(cohort, move.week);
		add(people.get(move.personId), {
			key: `makeup:${move.id}`, kind: 'sessions', href: '/portal/aisf/', action: 'Change make-up',
			text: `You are making up week ${move.week} with cohort ${cohort.id}: ${at(session.start)}${session.location ? ` in ${session.location}` : ''}${runners.length ? `, with ${listed(runners)}` : ''}.`,
			note: 'Your own cohort will not expect you that week.'
		});
	}

	// Marked absent while another cohort still meets that week.
	for (const entry of d.register) {
		const person = people.get(entry.personId);
		if (entry.status !== 'absent' || !person?.cohortId || isExample(person.cohortId)) continue;
		if (d.switches.some(s => s.personId === person.id && s.kind === 'makeup' && s.week === entry.week && s.status !== 'declined')) continue;
		const open = d.cohorts.filter(c => c.id !== person.cohortId && !isExample(c.id) && new Date(sessionOf(d, c.id, entry.week)?.start ?? 0).getTime() > now.getTime()).length;
		if (!open) continue;
		add(person, {
			key: `absent:${entry.week}:${person.id}`, kind: 'sessions', href: '/portal/aisf/', action: 'Schedule a make-up',
			text: `You were marked absent for week ${entry.week}. ${open === 1 ? 'One other cohort still meets' : `${open} other cohorts still meet`} this week.`
		});
	}

	// The week's attendance for the AISF directors, from a day after its last session until four days after.
	const cohorts = d.cohorts.filter(c => !isExample(c.id));
	for (const week of WEEKS) {
		const last = Math.max(0, ...cohorts.map(c => new Date(sessionOf(d, c.id, week)?.start ?? 0).getTime()));
		const since = now.getTime() - last;
		if (!last || since < DAY || since > 4 * DAY) continue;
		const fellows = d.people.filter(p => p.cohortId && cohorts.some(c => c.id === p.cohortId) && !isExample(p.id));
		const here = new Set(cohorts.flatMap(c => [...attended(d, c.id, week)]));
		const came = fellows.filter(p => here.has(p.id)).length;
		const elsewhere = d.switches.filter(s => s.kind === 'makeup' && s.status === 'approved' && s.week === week && s.from !== s.to && here.has(s.personId)).length;
		const missing = fellows.filter(p => !d.forms.some(f => f.personId === p.id && f.week === week)).length;
		for (const person of people.values()) {
			if (!directsAisf(d, person)) continue;
			add(person, {
				key: `week:${week}:${person.id}`, kind: 'requests', href: `/portal/aisf/?view=attendance&tab=overview&week=${week}`, action: 'Open overview',
				text: `Week ${week} is done: ${came} of ${count(fellows.length, 'fellow')} attended${elsewhere ? `, ${elsewhere} of them in another cohort to make it up` : ''}.`,
				note: missing ? `${count(missing, 'form')} ${missing === 1 ? 'is' : 'are'} missing.` : undefined
			});
		}
	}

	// A seat that opened: someone a past run saw waiting for a member meeting now has one.
	for (const event of d.events) {
		if (!isMeeting(event) || new Date(event.start).getTime() <= now.getTime()) continue;
		for (const signup of event.signups ?? []) {
			const mine = signupOf(event, signup.personId);
			if (!mine) continue;
			const waiting = `waiting:${event.id}:${signup.personId}`;
			const base = { kind: 'sessions' as const, href: '/portal/meetings/', action: 'Open meeting' };
			if (mine.waiting) add(people.get(signup.personId), { ...base, key: waiting, silent: true, text: '' }, event);
			else if (sent.has(waiting)) {
				const behind = seats(event, mine.section).waiting.length;
				add(people.get(signup.personId), {
					...base, key: `seat:${event.id}:${signup.personId}`,
					also: { action: 'Give up my seat', href: '/portal/meetings/', do: { name: 'registerSection', args: [event.id, null], done: 'You gave up your seat.',
						confirm: { title: 'Give up your seat?', text: `You will no longer be signed up for ${event.title}.`, yes: 'Give up my seat', no: 'Keep it' } } },
					text: `A seat opened at ${event.title} and it is yours: ${at(event.start)} at ${sectionPlace(mine.section)}.`,
					note: behind ? `${count(behind, 'person').replace('persons', 'people')} ${behind === 1 ? 'is' : 'are'} waiting behind you.` : undefined
				}, event);
			}
		}
	}

	// How many came, to whoever added the event, from when it ends until a day after.
	for (const event of d.events) {
		const over = now.getTime() - new Date(event.end ?? new Date(event.start).getTime() + 2 * HOUR).getTime();
		const came = (d.checkins[event.id] ?? []).length;
		const expected = new Set([...(event.signups ?? []).map(s => s.personId), ...(d.rsvps[event.id] ?? [])]).size;
		if (event.source !== 'portal' || !event.createdBy || over < 0 || over > DAY || !(came || expected)) continue;
		add(people.get(event.createdBy), {
			key: `after:${event.id}`, kind: 'sessions', href: `/portal/events/?tab=checkin&event=${event.id}`, action: 'Open check-in',
			text: expected ? `${came} of ${expected} who signed up checked in at ${event.title}.` : `${count(came, 'person').replace('persons', 'people')} checked in at ${event.title}.`
		}, event);
	}

	// Photos, to the people who ran an event, from when it ends until three days after.
	for (const event of [...d.events, ...calendar.filter(item => !d.events.some(other => other.id === item.id))]) {
		const over = now.getTime() - new Date(event.end ?? new Date(event.start).getTime() + 2 * HOUR).getTime();
		if (isExample(event.id) || !takesPhotos(event) || over < 0 || over > 3 * DAY) continue;
		for (const id of organizersOf(d, event)) {
			add(people.get(id), {
				key: `photos:${event.id}:${id}`, kind: 'sessions', open: true, href: photoFolder(event), action: 'Add photos',
				text: `Did anyone take photos at ${event.title}? Please add them to MAIA’s drive.`,
				note: 'Make a folder with the event’s name and date, and put them in it.'
			}, event);
		}
	}

	// Fellows who applied for membership and have no feedback from this facilitator yet: one message with the whole
	// list, sent when an application has come in that no earlier list named, and at most once a day. The key holds
	// the day and the applications that are new, so a later run knows which ones a facilitator has been told about.
	for (const id of facilitators) {
		const mine = new Set(d.cohorts.filter(c => !isExample(c.id) && c.facilitatorIds.includes(id)).map(c => c.id));
		const waiting = d.membership
			.filter(m => m.status === 'pending' && !isExample(m.id) && m.personId && m.personId !== id && mine.has(people.get(m.personId)?.cohortId ?? '') && !(m.context ?? []).some(c => c.by === id))
			.sort((a, b) => a.at.localeCompare(b.at));
		const earlier = [...sent].filter(key => key.startsWith(`fellowapps:${id}:`)).map(key => key.split(':'));
		const told = new Set(earlier.flatMap(parts => parts.slice(3).join(':').split('+')));
		const fresh = waiting.filter(m => !told.has(m.id));
		if (!fresh.length || earlier.some(parts => parts[2] === day(now))) continue;
		add(people.get(id), {
			key: `fellowapps:${id}:${day(now)}:${fresh.map(m => m.id).join('+')}`, kind: 'requests', open: true, href: '/portal/membership/?tab=fellows', action: 'Give feedback', asks: fresh.map(m => `feedback:${m.id}`),
			text: `Your fellows who applied for membership and are waiting on your feedback:\n${waiting.map(m => `• ${m.name}`).join('\n')}`
		});
	}

	// News.
	// Added to a project by its leads.
	for (const project of d.projects) {
		if (project.status !== 'active' || project.tool || isExample(project.id)) continue;
		for (const id of project.contributorIds) {
			if (id === project.proposedBy) continue;
			// The page it opens is for organizers and exec (opening.ts).
			if (!insider(people.get(id))) continue;
			add(people.get(id), {
				key: `joined:${project.id}:${id}`, news: true, kind: 'requests', href: `/portal/projects/${project.id}/`, action: 'Open project',
				text: `You are now on ${project.name}${project.leadIds.length ? `, led by ${listed(project.leadIds)}` : ''}.`
			});
		}
	}

	// Marked inactive on a project after being reminded and logging nothing: told once, with the way back.
	for (const project of d.projects) {
		if (project.status !== 'active' || isExample(project.id)) continue;
		for (const entry of project.log) {
			if (!entry.id.startsWith('quiet-') || !project.inactiveIds.includes(entry.authorId) || !insider(people.get(entry.authorId))) continue;
			add(people.get(entry.authorId), {
				key: `quiet:${entry.id}`, news: true, kind: 'projectUpdate', href: `/portal/projects/${project.id}/`, action: 'Mark myself active',
				do: { name: 'setProjectActive', args: [project.id, true], done: `You are active on ${project.name} again.` },
				also: { action: 'Open project', href: `/portal/projects/${project.id}/` },
				text: `You were marked inactive on ${project.name}: no activity logged for ${entry.text.match(/\d+/)?.[0] ?? 'many'} days.`
			});
		}
	}

	// Thanks someone left for you: the words, who from (unless it was sent without a name, before every one had it), and where to thank someone in turn.
	for (const thanks of d.thanks) {
		add(people.get(thanks.toId), {
			key: `thanks:${thanks.id}`, heart: `thanks:${thanks.id}`, hearts: d.hearts?.[`thanks:${thanks.id}`]?.length, news: true, personal: true, kind: 'thanks', href: '/portal/account/?tab=appreciation', action: 'See your appreciation',
			also: { action: 'Send appreciation', href: '/portal/account/?tab=appreciation&new=1' },
			text: `${thanks.named && people.has(thanks.fromId) ? who(thanks.fromId) : 'Someone'} thanked you: “${thanks.text}”`
		});
	}

	// A fellow placed in a cohort: who runs it, and where and when it next meets.
	for (const person of people.values()) {
		const cohort = d.cohorts.find(c => c.id === person.cohortId);
		if (!cohort || isExample(cohort.id) || cohort.facilitatorIds.includes(person.id)) continue;
		const week = WEEKS.find(w => new Date(sessionOf(d, cohort.id, w)?.start ?? 0).getTime() > now.getTime());
		const session = week === undefined ? undefined : sessionOf(d, cohort.id, week);
		if (week === undefined || !session) continue;
		add(person, {
			key: `welcome:${cohort.id}:${person.id}`, news: true, kind: 'sessions', href: '/portal/', action: 'Open the portal',
			text: `Welcome to AISF. You are in cohort ${cohort.id}${cohort.facilitatorIds.length ? ` with ${listed(cohort.facilitatorIds)}` : ''}. Your ${week === WEEKS[0] ? 'first' : 'next'} session is ${on(session.start)}${session.location ? ` in ${session.location}` : ''}: ${topic(week)}.`
		});
	}

	// The week's note for exec, on Monday: what is waiting on the board and what the week holds. Nothing to say, no note.
	if (weekday(now) === 'Monday') {
		const waiting = d.membership.filter(a => a.status === 'pending' && !isExample(a.id)).length;
		const proposed = d.projects.filter(p => p.status === 'proposed' && !isExample(p.id));
		const uncovered = d.cohorts.filter(c => !isExample(c.id)).flatMap(cohort => [...new Set((cohort.away ?? []).filter(item => item.cover).map(item => item.week))].flatMap(week => {
			const session = sessionOf(d, cohort.id, week);
			const ahead = session ? new Date(session.start).getTime() - now.getTime() : 0;
			const asked = (cohort.away ?? []).filter(item => item.week === week && item.cover).length;
			return ahead > 0 && ahead <= 7 * DAY && (cohort.covers ?? []).filter(item => item.week === week).length < asked ? [`Cohort ${cohort.id} has no cover for ${at(session.start)}.`] : [];
		}));
		const since = new Date(now.getTime() - 7 * DAY).toISOString();
		const joined = [...people.values()].filter(p => p.role === 'member' && (p.roleSince ?? '') > since).map(p => p.id);
		const lines = [
			...(waiting ? [`${count(waiting, 'member application')} ${waiting === 1 ? 'is' : 'are'} waiting for review.`] : []),
			...(proposed.length ? [`${count(proposed.length, 'project proposal')} ${proposed.length === 1 ? 'is' : 'are'} undecided: ${proposed.map(p => p.name).join(', ')}.`] : []),
			...uncovered,
			...(joined.length ? [`${count(joined.length, 'new member')} this past week: ${listed(joined)}.`] : [])
		];
		const pages = [...(waiting ? [{ action: 'Review applications', href: '/portal/membership/' }] : []), ...(proposed.length ? [{ action: 'Review proposals', href: '/portal/projects/' }] : []), { action: 'Open the portal', href: '/portal/' }];
		for (const person of people.values()) {
			if (!lines.length || !can(person.role, 'approvals')) continue;
			add(person, { key: `brief:${day(now)}:${person.id}`, news: true, kind: 'requests', ...pages[0], also: pages[1], text: `This week at MAIA:\n${lines.map(line => `• ${line}`).join('\n')}` });
		}
	}

	// Member meetings in the next 24 hours.
	for (const event of d.events) {
		if (!isMeeting(event) || !soon(event.start)) continue;
		const signedUp = [...new Set([...(event.signups ?? []).map(s => s.personId), ...(d.rsvps[event.id] ?? [])])];
		const topics = byInterest ? event.topics ?? [] : [];
		const when = day(new Date(event.start)) === day(now) ? 'today' : 'tomorrow';
		const place = event.location || [...new Set((event.sections ?? []).map(sectionPlace))].join(' or ');
		const where = place.startsWith('MAIA office') ? `the ${place}` : place;
		// With topics, those who picked one hear about it, and whoever added it is reminded; otherwise everyone is.
		const host = d.people.find(p => p.id === event.createdBy && seesMeetings(p));
		const invited = signedUp.length ? signedUp : topics.length ? (host ? [host.id] : []) : d.people.filter(p => seesMeetings(p)).map(p => p.id);
		if (topics.length) for (const person of d.people) {
			const picked = topics.filter(id => person.interests?.includes(id));
			if (!picked.length || !seesMeetings(person) || invited.includes(person.id)) continue;
			const said = (ids: typeof topics) => list(ids.map(id => TOPICS[id].label.toLowerCase()));
			const readings = (event.readings ?? []).map(item => item.title);
			add(person, {
				key: `meeting:${event.id}:${person.id}`, kind: 'sessions', href: event.url ?? '/portal/meetings/', action: 'Register here',
				text: `There’s a member meeting about ${said(topics)} ${when}, ${at(event.start)}! Join us${where ? ` at ${where}` : ''}${readings.length ? ` to talk about ${list(readings)}` : ''}.`,
				note: `“${event.title}”. You picked ${said(picked)} on your Account page, where you can change your topics.`
			}, event);
		}
		for (const id of invited) {
			const others = signedUp.filter(other => other !== id);
			add(people.get(id), {
				key: `meeting:${event.id}:${id}`, kind: 'sessions', href: '/portal/meetings/', action: 'Open meeting',
				text: `Member meeting ${when}: ${event.title}, ${at(event.start)}${where ? ` at ${where}` : ''}.`,
				note: !signedUp.length ? undefined
					: signedUp.includes(id) ? (others.length ? `You are signed up with ${listed(others)}.` : 'You are the only one signed up so far.')
					: `${count(signedUp.length, 'person').replace('persons', 'people')} signed up: ${listed(signedUp)}.`
			}, event);
		}
	}

	// What the portal is waiting on each person for. A new project is news for everyone at once, so it belongs
	// in one post in a channel rather than a message to each person; Atlas leaves it out. A thank-you has its own
	// message (above), and a heart on one is not worth any: it waits on the portal.
	for (const person of people.values()) {
		for (const notice of notices(seen(person), person, now)) {
			if (notice.kind === 'newProject' || aboutThanks(notice)) continue;
			// The week's form and marking attendance are asked for once the session is over (the form an hour
			// after), not from the start of the week.
			const [what, ...rest] = (notice.ask ?? '').split(':');
			if (what === 'form' || what === 'mark') {
				const week = Number(rest[rest.length - 1]);
				const move = d.switches.find(s => s.personId === person.id && s.kind === 'makeup' && s.status === 'approved' && s.week === week);
				const session = sessionOf(d, what === 'mark' ? rest[0] : move?.to ?? person.cohortId ?? '', week);
				if (session && now.getTime() < new Date(session.end ?? session.start).getTime() + (what === 'form' ? HOUR : 0)) continue;
			}
			add(person, {
				key: `notice:${notice.kind}:${notice.href}:${notice.text}${notice.kind === 'projectUpdate' ? `:${weekOf(now)}` : ''}`,
				kind: notice.kind, href: notice.choices?.[0].href ?? notice.href, action: notice.choices?.[0].action ?? notice.action, do: notice.choices?.[0].do, also: notice.choices?.[1], ask: notice.ask, until: notice.until,
				text: notice.say ?? `${notice.text}.${notice.note ? ` ${notice.note}.` : ''}`
			});
		}
	}
	return out;
}
