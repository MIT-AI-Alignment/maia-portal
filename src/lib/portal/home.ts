// The home page: one timeline from now on. Things waiting on you sit at Now (or at their deadline), the
// next event opens up as a ticket, and the rest of the next two weeks follow as stops on the line.
import { loose, roundsDue } from './rounds.ts';
import { WEEK_TOPICS } from './aisf.ts';
import { isMeeting } from './meetings.ts';
import { rsvpHost } from './events.ts';
import { dayKey } from './format.ts';
import { pollOpen } from './model.ts';
import type { Database, Person, PortalEvent } from './model.ts';
import type { Notice } from './notices.ts';

const DAYS = 14;

/** What sort of event this is, for its colour on the line and the small label on its ticket. */
export type Look = 'aisf' | 'meeting' | 'talk' | 'social' | 'organizers' | 'other';

export function lookOf(event: PortalEvent): Look {
	if (event.source === 'aisf') return 'aisf';
	if (isMeeting(event)) return 'meeting';
	if (event.kind === 'speaker' || rsvpHost(event.url) === 'Luma') return 'talk';
	if (event.kind === 'social' || rsvpHost(event.url) === 'Partiful') return 'social';
	if (event.audience === 'organizers' || event.audience === 'exec') return 'organizers';
	return 'other';
}

/** The ticket's small label and its big poster line. */
export function posterOf(event: PortalEvent): { label: string; title: string } {
	if (event.source === 'aisf') {
		const week = Number(event.id.split('-').pop());
		return { label: `AISF week ${week}`, title: WEEK_TOPICS[week] ?? event.title };
	}
	const look = lookOf(event);
	const [head, ...rest] = event.title.split(/:\s+/);
	// "Member meeting: Scalable oversight" sets the topic big and the kind small.
	if (rest.length && head.length <= 24) return { label: head, title: rest.join(': ') };
	const label = { meeting: 'Member meeting', talk: 'Talk', social: 'Social', organizers: 'Organizers', aisf: 'AISF', other: '' }[look];
	return { label, title: event.title };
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

/** The next event (on now, or coming up) and the stops two weeks out, in time order. The next event opens
 * as a ticket only when it has a poster uploaded; otherwise it is the first stop like any other. */
export function timeline(schedule: PortalEvent[], dated: Due[], now = new Date()): { next?: PortalEvent; ticket?: PortalEvent; stops: Stop[] } {
	const nowIso = now.toISOString();
	const end = new Date(now.getTime() + DAYS * 864e5).toISOString();
	const ahead = schedule.filter(e => (e.end ?? e.start) >= (e.start.length === 10 ? dayKey(now) : nowIso) && e.start <= end);
	const next = ahead[0];
	const ticket = next?.poster ? next : undefined;
	const rest = ticket ? ahead.slice(1) : ahead;
	const stops: Stop[] = [
		...rest.map((event): Stop => ({ kind: 'event', at: event.start, event })),
		...dated.map((due): Stop => ({ kind: 'due', at: due.at, due }))
	].sort((a, b) => a.at.localeCompare(b.at));
	return { next, ticket, stops };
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
