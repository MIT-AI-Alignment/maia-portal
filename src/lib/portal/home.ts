// Home's list of what is coming up: the next events, and forecasts and polls that close soon on the day they close.
import { loose, roundsDue } from './rounds.ts';
import { dayKey } from './format.ts';
import { isMeeting } from './meetings.ts';
import { kindOf } from './events.ts';
import { firstOfEach } from './series.ts';
import { WEEK_TOPICS } from './aisf.ts';
import { pollOpen } from './model.ts';
import type { Database, Person, PortalEvent } from './model.ts';
import type { Notice } from './notices.ts';

const DAYS = 14;

/** Where the screen has room for Home's side column beside the feed. The same width is in its styles. */
export const SIDE_BY_SIDE = '(min-width: 1080px)';

/** The ticket's small label and its title: "Member meeting: Scalable oversight" has the topic large and the kind small. */
export function posterOf(event: PortalEvent): { label: string; title: string } {
	if (event.source === 'aisf') {
		const week = Number(event.id.split('-').pop());
		return { label: `AISF week ${week}`, title: WEEK_TOPICS[week] ?? event.title };
	}
	const [head, ...rest] = event.title.split(/:\s+/);
	if (rest.length && head.length <= 24) return { label: head, title: rest.join(': ') };
	const kind = isMeeting(event) ? 'meeting' : kindOf(event);
	const label = { meeting: 'Member meeting', speaker: 'Talk', social: 'Social', other: '' }[kind] ?? '';
	return { label: event.title.toLowerCase().includes(label.toLowerCase()) ? '' : label, title: event.title };
}

export type Due = { at: string; text: string; note?: string; href: string; action: string; dismiss?: string };

/** Waiting on you: notices, forecasting rounds, and, where the whole forum is open to you (`forum`), questions and polls you have not answered yet. */
export function dues(d: Database, person: Person, waiting: Notice[], forum: boolean, now = new Date()): { now: Due[]; dated: Due[] } {
	const nowIso = now.toISOString();
	const end = new Date(now.getTime() + DAYS * 864e5).toISOString();
	const all: Due[] = waiting.map(n => ({ at: n.until ?? '', text: n.text, note: n.note, href: n.href, action: n.action, dismiss: n.dismiss }));
	all.push(...roundsDue(d, person, now));
	if (forum) {
		const forecast = new Set(d.forecasts.filter(f => f.personId === person.id).map(f => f.questionId));
		for (const q of loose(d.questions)) {
			if (q.outcome !== undefined || q.closes <= nowIso || forecast.has(q.id)) continue;
			all.push({ at: q.closes, text: `Forecast: ${q.title}`, href: `/portal/forum/?tab=forecasts#${q.id}`, action: 'Forecast' });
		}
		for (const p of d.polls) {
			if (!pollOpen(p, nowIso) || p.votes[person.id] !== undefined) continue;
			all.push({ at: p.closes ?? '', text: `Poll: ${p.title}`, href: `/portal/forum/?tab=polls#${p.id}`, action: 'Answer' });
		}
	}
	// A deadline past the two weeks shown, or none at all, waits at Now.
	const dated = all.filter(item => item.at && item.at > nowIso && item.at <= end).sort((a, b) => a.at.localeCompare(b.at));
	return { now: all.filter(item => !dated.includes(item)), dated };
}

export type Stop = { kind: 'event'; at: string; event: PortalEvent } | { kind: 'due'; at: string; due: Due };

/** The next `most` events, one that is on now included and a repeating one once, and what is due, in time order. */
export function coming(schedule: PortalEvent[], dated: Due[], now = new Date(), most = 6): Stop[] {
	const nowIso = now.toISOString();
	const ahead = firstOfEach(schedule.filter(e => (e.end ?? e.start) >= (e.start.length === 10 ? dayKey(now) : nowIso))).slice(0, most);
	return [
		...ahead.map((event): Stop => ({ kind: 'event', at: event.start, event })),
		...dated.map((due): Stop => ({ kind: 'due', at: due.at, due }))
	].sort((a, b) => a.at.localeCompare(b.at));
}

/** Who is going: the cohort for an AISF session, else whoever registered or said they are going. */
export function goingTo(d: Database, event: PortalEvent): string[] {
	if (event.source === 'aisf') {
		const cohortId = event.id.split('-').slice(1, -1).join('-');
		const cohort = d.cohorts.find(c => c.id === cohortId);
		return [...(cohort?.facilitatorIds ?? []), ...d.people.filter(p => p.cohortId === cohortId).map(p => p.id)];
	}
	return [...new Set([...(d.rsvps[event.id] ?? []), ...(event.signups ?? []).map(s => s.personId)])];
}
