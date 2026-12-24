// MAIA's past events that have an entry of their own: when and where each was, what it was, and the folder of its
// photos in MAIA's Drive. Shown when an event is opened in someone's history, and under Past on the Events page.
// A folder is given by its name inside "MAIA Photos …", and the server finds its address (api/photos), so none is in this
// file. Only folders whose photos are of that event belong here. To add an event, add a line.
import { getEventMedia } from '../eventMedia.ts';
import { orientationSummary } from '../eventCollections.ts';
import { dayKey, daySpan, shortDay } from './format.ts';
import type { PortalEvent } from './model.ts';

export type PastEntry = {
	id: string;
	/** What the event is called in MAIA People and on the calendars. */
	names: RegExp;
	title: string;
	/** First and last day. The term comes from the first. */
	from: string;
	to?: string;
	place?: string;
	/** The entry it was part of. */
	part?: string;
	folder?: string;
	/** Its entry on the public calendar, for the picture and the summary the website has. */
	calendarId?: string;
	/** Not on any calendar, so Past lists it from here. */
	unlisted?: boolean;
};

export const PAST_EVENTS: PastEntry[] = [
	{ id: 'retreat-sp26', names: /\bretreat\b/i, title: 'Organizer Retreat', from: '2026-02-06', to: '2026-02-08', unlisted: true },
	{ id: 'summer-workshop-2026', names: /\bworkshop\b/i, title: 'Summer Workshop', from: '2026-08-28', to: '2026-08-30', place: 'Essex Woods', folder: 'AISST x MAIA Workshop 8/28', calendarId: 'maia-archive-ca2869a6e8b429f9d52e4757a70b52dd' },
	{ id: 'orientation-2026', names: /^orientation\b/i, title: 'Orientation 2026', from: '2026-09-02', to: '2026-09-08', folder: 'Orientation 2026' },
	{ id: 'midway-2026', names: /\bmidway\b|^club fair\b/i, title: 'Midway', from: '2026-09-04', part: 'orientation-2026', folder: 'Midway 9/4', calendarId: '2imhqm5t4ptse1lu2r1t0q423p' },
	// The folder's name says 9/10, but the social and its photos are from September 4.
	{ id: 'rooftop-2026', names: /\brooftop\b/i, title: 'Rooftop Garden Social', from: '2026-09-04', part: 'orientation-2026', folder: 'Rooftop Social 9/10', calendarId: '7e81i63hh3mg753dh2ar60bq81' },
	{ id: 'climbing-2026', names: /\bclimbing\b/i, title: 'Rock Climbing', from: '2026-09-05', part: 'orientation-2026', folder: 'Climbing 9/5', calendarId: '545d2vne11hmvund2no6csn2fd' },
	{ id: 'openai-incident-2026', names: /\bopenai\b.*\bincident\b/i, title: 'OpenAI Hacking Incident Explained', from: '2026-09-05', part: 'orientation-2026', folder: 'OpenAI Incident 9/5', calendarId: '5oa8mnfra5idfaeotp3g5s0clc' },
	{ id: 'tabletop-2026', names: /\btabletop\b/i, title: 'AGI Tabletop Exercises', from: '2026-09-06', part: 'orientation-2026', calendarId: '7ncgb2npn6k3ipn5atj981hs56' },
	{ id: 'cruise-2026', names: /\bcruise\b/i, title: 'Sunset Cruise', from: '2026-09-07', part: 'orientation-2026', folder: 'Sunset Cruise 9/7', calendarId: '6ja895bhclgqneiankcah6ugl0' },
	{ id: 'grad-fair-2026', names: /\bgrad(uate)?\b.*\b(tabling|fair)\b/i, title: 'Graduate Resource Fair', from: '2026-09-08', part: 'orientation-2026', folder: 'Graduate Club Fair 9/8', calendarId: '048peimga0769t74arerciidtn' },
	{ id: 'retreat-fa26', names: /\bretreat\b/i, title: 'Organizer Retreat', from: '2026-09-18', to: '2026-09-20', place: 'Fairlee, Vermont', folder: 'Organizer Retreat 2026', unlisted: true },
	{ id: 'dwarkesh-2026', names: /\bdwarkesh\b/i, title: 'Dwarkesh Patel', from: '2026-09-23', folder: 'Dwarkesh Talk 9/23', unlisted: true },
	{ id: 'casper-2026', names: /\b(casper|cas)\b/i, title: 'Stephen Casper', from: '2026-10-06', folder: 'Cas Talk 10/6' },
	{ id: 'lovely-2026', names: /\bgarrison lovely\b/i, title: 'Garrison Lovely', from: '2026-10-21', folder: 'Garrison Lovely 10/21' },
	{ id: 'workshop-1-fa26', names: /\bworkshop 1\b/i, title: 'Workshop 1', from: '2026-11-06', to: '2026-11-08', unlisted: true },
	{ id: 'carson-2026', names: /\bbrad carson\b/i, title: 'Brad Carson', from: '2026-11-12', folder: 'Brad Carson 2026-11-12' },
	{ id: 'cbai-mixer-2026', names: /\bcbai\b/i, title: 'MAIA x CBAI Mixer', from: '2026-11-12', folder: 'MAIA x CBAI Mixer 11/12/26', unlisted: true },
	{ id: 'workshop-2-fa26', names: /\bworkshop 2\b/i, title: 'Workshop 2', from: '2026-11-13', to: '2026-11-15', unlisted: true },
	{ id: 'steinhardt-2026', names: /\bsteinhardt\b/i, title: 'Jacob Steinhardt', from: '2026-11-17', folder: 'Jacob Steinhardt 2026-11-17', unlisted: true },
	{ id: 'jurkovic-2026', names: /\bjurkovic\b/i, title: 'Nikola Jurkovic', from: '2026-11-20', folder: 'Nikola Jurkovic 2026-11-20', unlisted: true },
	{ id: 'workshop-3-fa26', names: /\bworkshop 3\b/i, title: 'Workshop 3', from: '2026-11-20', to: '2026-11-22', unlisted: true }
];

/** The term of a day, as history writes it: "Fall 2026". */
const termOf = (day: string) => `${Number(day.slice(5, 7)) <= 5 ? 'Spring' : Number(day.slice(5, 7)) <= 8 ? 'Summer' : 'Fall'} ${day.slice(0, 4)}`;

/** The entry of an event by its name and its day, or its term where the day on record may be the day a form was filled in. */
export const entryOf = (name: string, at: { day: string } | { term: string }): PastEntry | undefined =>
	PAST_EVENTS.find(entry => entry.names.test(name) && ('day' in at ? at.day >= entry.from && at.day <= (entry.to ?? entry.from) : at.term === termOf(entry.from)));

/** What it was part of, such as Orientation. */
export const partOf = (entry: PastEntry) => PAST_EVENTS.find(other => other.id === entry.part);
/** "Sep 5", or "Sep 18 – 20". */
export const datesOf = (entry: PastEntry) => (entry.to ? daySpan(entry.from, entry.to) : shortDay(entry.from));

/** The summary and picture the website has for it. */
export function entryDetail(entry: PastEntry): { about?: string; image?: { src: string; alt: string } } {
	if (!entry.calendarId) return {};
	const event = { id: `${entry.calendarId}@google.com`, title: entry.title, start: entry.from, kind: 'event' as const };
	const media = getEventMedia(event);
	return { about: orientationSummary(event), ...(media ? { image: { src: media.imageUrl, alt: media.imageAlt } } : {}) };
}

/** Events with the ones no calendar has. */
export const withUnlisted = (events: PortalEvent[]): PortalEvent[] => [
	...events,
	...PAST_EVENTS.filter(entry => entry.unlisted && !events.some(event => entryOf(event.title, { day: dayKey(event.start) }) === entry)).map((entry): PortalEvent => ({
		id: `past:${entry.id}`, title: entry.title, start: entry.from, ...(entry.to ? { end: entry.to } : {}), ...(entry.place ? { location: entry.place } : {}), audience: /retreat/i.test(entry.title) ? 'organizers' : 'everyone', source: 'calendar'
	}))
];

type DriveFolder = { id: string; name: string; parent?: string };
const plain = (name: string) => name.replace(/\s+/g, ' ').trim().toLowerCase();

/** The address of each entry's photos, from the drive's folders: only folders inside a "MAIA Photos …" one, and only
 * where one folder has the name. A renamed folder loses its link until its line above is changed. */
export function photoLinks(folders: DriveFolder[]): Record<string, string> {
	const byId = new Map(folders.map(folder => [folder.id, folder]));
	const inPhotos = (folder: DriveFolder) => {
		for (let up = byId.get(folder.parent ?? ''), hops = 0; up && hops < 10; up = byId.get(up.parent ?? ''), hops++) if (/^MAIA Photos\b/i.test(up.name)) return true;
		return false;
	};
	const photos = folders.filter(inPhotos);
	return Object.fromEntries(PAST_EVENTS.flatMap(entry => {
		const found = entry.folder ? photos.filter(folder => plain(folder.name) === plain(entry.folder!)) : [];
		return found.length === 1 ? [[entry.id, `https://drive.google.com/drive/folders/${found[0].id}`]] : [];
	}));
}
