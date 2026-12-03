// Atlas, MAIA's reminder bot: what each person should be reminded of right now. Pure, like the
// rest of the portal's rules, so the server can send it on Slack today and a phone app could
// send the same reminders as push notifications later. Sending is in server/portal/atlas.ts.
//
// Two kinds of reminder:
//  - the day before: an AISF session you facilitate, cover or attend, and a member meeting you
//    signed up for (or, with no sign-ups, every active member);
//  - what the portal is waiting on you for (notices.ts): the weekly form, logging project hours,
//    requests to review, one-on-ones. New projects are left for a channel post.
// Each reminder has a key, and the server sends a key once. Muted kinds are left out.
import { WEEKS, movement, sessionOf } from './aisf.ts';
import { running } from './activity.ts';
import { isMeeting, seesMeetings } from './meetings.ts';
import { notices } from './notices.ts';
import { isExample, type Database, type NoticeKind, type Person } from './model.ts';

export type Reminder = { key: string; personId: string; kind: NoticeKind; text: string; href: string };

/** Where the name comes from. Shown on the account page to whoever opens it. */
export const WHY_ATLAS = 'In Greek mythology, Maia is the daughter of Atlas, the Titan who holds up the sky.';

const DAY = 24 * 60 * 60 * 1000;
const at = (iso: string) =>
	new Intl.DateTimeFormat('en-US', { weekday: 'long', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }).format(new Date(iso));
/** The week of the year, so a standing nudge (log your hours) comes at most once a week. */
const weekOf = (now: Date) => Math.floor(now.getTime() / (7 * DAY));

/** `seen` gives what one person may see (the server's view.ts), so their to-do list is worked out, and worded,
 * from only that. */
export function reminders(d: Database, now = new Date(), seen: (person: Person) => Database = () => d): Reminder[] {
	const people = new Map(d.people.filter(p => !isExample(p.id)).map(p => [p.id, p]));
	const out: Reminder[] = [];
	const add = (person: Person | undefined, reminder: Omit<Reminder, 'personId'>) => {
		if (person && !(person.muted ?? []).includes(reminder.kind)) out.push({ ...reminder, personId: person.id });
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
			const where = cohort.room ? ` in ${cohort.room}` : '';
			for (const id of running(cohort, week)) {
				const covering = !cohort.facilitatorIds.includes(id);
				add(people.get(id), {
					key: `session:${cohort.id}:${week}:${id}`, kind: 'sessions', href: `/portal/aisf/?view=attendance&week=${week}`,
					text: `Tomorrow you are ${covering ? 'covering' : 'facilitating'} AISF cohort ${cohort.id}, week ${week}: ${at(session.start)}${where}. Check fellows in from the portal with their QR codes.`
				});
			}
			const moves = movement(d, cohort.id, week);
			const away = new Set(moves.elsewhere.map(s => s.personId));
			const fellows = [...d.people.filter(p => p.cohortId === cohort.id && !away.has(p.id)).map(p => p.id), ...moves.joining.map(s => s.personId)];
			for (const id of fellows) {
				add(people.get(id), {
					key: `session:${cohort.id}:${week}:${id}`, kind: 'sessions', href: '/portal/aisf/',
					text: `Your AISF session is tomorrow: week ${week}, ${at(session.start)}${where}. Bring your check-in code from the portal (Account, top right).`
				});
			}
		}
	}

	// Thanks someone left for you: the words, and who from when they added their name.
	for (const thanks of d.thanks) {
		add(people.get(thanks.toId), {
			key: `thanks:${thanks.id}`, kind: 'thanks', href: '/portal/account/?tab=thanks',
			text: `${thanks.named && people.has(thanks.fromId) ? people.get(thanks.fromId)!.name : 'Someone'} thanked you: “${thanks.text}”`
		});
	}

	// Member meetings in the next 24 hours.
	for (const event of d.events) {
		if (!isMeeting(event) || !soon(event.start)) continue;
		const signedUp = [...new Set([...(event.signups ?? []).map(s => s.personId), ...(d.rsvps[event.id] ?? [])])];
		const who = signedUp.length ? signedUp : d.people.filter(p => seesMeetings(p)).map(p => p.id);
		for (const id of who) {
			add(people.get(id), {
				key: `meeting:${event.id}:${id}`, kind: 'sessions', href: '/portal/meetings/',
				text: `Member meeting tomorrow: ${event.title}, ${at(event.start)}${event.location ? ` at ${event.location}` : ''}.`
			});
		}
	}

	// What the portal is waiting on each person for. A new project is news for everyone at once, so it belongs
	// in one post in a channel rather than a message to each person; Atlas leaves it out.
	for (const person of people.values()) {
		for (const notice of notices(seen(person), person, now)) {
			if (notice.kind === 'newProject') continue;
			add(person, {
				key: `notice:${notice.kind}:${notice.href}:${notice.text}${notice.kind === 'projectUpdate' ? `:${weekOf(now)}` : ''}`,
				kind: notice.kind, href: notice.href, text: `${notice.text}${notice.note ? ` (${notice.note})` : ''}.`
			});
		}
	}
	return out;
}
