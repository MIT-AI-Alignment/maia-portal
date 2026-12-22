// Reminders people ask Atlas for in Slack ("ping me in 10 minutes"). Slack holds and posts them itself
// (chat.scheduleMessage), so they arrive on the minute and nothing is kept here: whose a reminder is, is the mention it
// opens with, which only this file writes. server/portal/personal.ts talks to Slack.

export type Scheduled = { id: string; channel_id: string; post_at: number; text?: string };

/** Slack takes a scheduled message at most 120 days ahead. */
const FURTHEST = 120 * 24 * 60 * 60;
/** Slack refuses to drop a message that goes out within a minute. */
export const TOO_LATE = 60;

const zones = new Map<string, Intl.DateTimeFormat>();
/** The clock in a time zone at a moment, as if it were UTC. */
function wall(ms: number, zone: string) {
	let format = zones.get(zone);
	if (!format) zones.set(zone, format = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }));
	const part = Object.fromEntries(format.formatToParts(ms).map(p => [p.type, Number(p.value)]));
	return Date.UTC(part.year, part.month - 1, part.day, part.hour, part.minute, part.second);
}

/** The time zone Slack has for someone, or Eastern when it has none that can be used. */
export function zoneOf(tz: string | undefined) {
	try { return new Intl.DateTimeFormat('en-US', { timeZone: tz || 'America/New_York' }).resolvedOptions().timeZone; } catch { return 'America/New_York'; }
}

/** "2026-12-25 17:00" on the clock in a time zone, as a moment in seconds. */
export function moment(local: string, zone: string): number | undefined {
	const m = /^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d)$/.exec(local.trim());
	if (!m) return;
	const [year, month, day, hour, minute] = m.slice(1).map(Number);
	const asked = Date.UTC(year, month - 1, day, hour, minute);
	if (new Date(asked).toISOString().slice(0, 16) !== `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}`) return;
	// Twice, for when the clocks change between the first guess and the answer.
	let at = asked;
	for (let i = 0; i < 2; i++) at = asked - (wall(at, zone) - at);
	return at / 1000;
}

/** YYYY-MM-DD in a time zone. */
export const dayIn = (at: Date, zone: string) => new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);

/** "today at 5:00 PM EST", "Fri, Jan 2 at 9:00 AM EST". */
export function spoken(seconds: number, zone: string, now: Date) {
	const at = new Date(seconds * 1000);
	const away = Math.round((Date.parse(dayIn(at, zone)) - Date.parse(dayIn(now, zone))) / 864e5);
	const day = away === 0 ? 'today' : away === 1 ? 'tomorrow' : at.toLocaleDateString('en-US', { timeZone: zone, weekday: 'short', month: 'short', day: 'numeric' });
	return `${day} at ${at.toLocaleTimeString('en-US', { timeZone: zone, hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).replace(/\u202f/g, ' ')}`;
}

export type Wanted = { in_minutes?: number; at?: string; about?: string };

/** When a reminder is to go out, or what to tell Claude when it can't. Minutes count from the message that asked. */
export function due(wanted: Wanted, zone: string, asked: number, now: Date): number | string {
	const soonest = Math.ceil(now.getTime() / 1000) + 10;
	let at: number | undefined;
	if (typeof wanted.in_minutes === 'number' && Number.isFinite(wanted.in_minutes) && wanted.in_minutes > 0) at = Math.max(soonest, Math.round(asked + wanted.in_minutes * 60));
	else if (wanted.at) {
		at = moment(wanted.at, zone);
		if (at === undefined) return 'Nothing is set. Give at as YYYY-MM-DD HH:MM on a 24-hour clock.';
		if (at < soonest) return `Nothing is set: ${spoken(at, zone, now)} has passed. If they plainly meant the next one, use that. Otherwise ask.`;
	}
	if (at === undefined) return 'Nothing is set. Give in_minutes or at. If they did not say when, ask.';
	return at > now.getTime() / 1000 + FURTHEST ? 'Nothing is set: Slack takes reminders up to 120 days ahead. Say so.' : at;
}

const flat = (text: string) => text.replace(/\s+/g, ' ').trim();
/** The message that will be posted. It mentions whoever asked and nobody else: any other mention in it is only text. */
export function reminderText(user: string, about = '') {
	const words = flat(about.replace(/<(https?:\/\/[^\s<>|]+)(?:\|[^<>]*)?>/g, '$1').replace(/<[@!#][^>]*>/g, '')).slice(0, 500);
	return `<@${user}> ${words ? `Reminder: ${words.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}` : 'You asked me to ping you now.'}`;
}

/** The reminders someone may see from here: their own, all of them in a direct message, and in a channel only that channel's. */
export const theirs = (all: Scheduled[], user: string, channel: string, dm: boolean) =>
	all.filter(one => one.text?.startsWith(`<@${user}> `) && (dm || one.channel_id === channel)).sort((a, b) => a.post_at - b.post_at);

/** Their reminders in words, with the ids to cancel them by. */
export const listed = (mine: Scheduled[], channel: string, zone: string, now: Date) => mine.map(one =>
	`${one.id}: ${spoken(one.post_at, zone, now)}, in ${one.channel_id === channel ? 'this conversation' : one.channel_id.startsWith('D') ? 'their direct messages' : `<#${one.channel_id}>`}, "${one.text!.replace(/^<@\w+> (Reminder: )?/, '')}"`).join('\n');
