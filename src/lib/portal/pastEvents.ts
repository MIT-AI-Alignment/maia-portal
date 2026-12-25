// MAIA's past events that have an entry of their own: when and where each was, what it was, and the folder of its
// photos in MAIA's Drive. Shown when an event is opened in someone's history, and under Past on the Events page.
// A folder is given by its name inside "MAIA Photos …", and the server finds its address (api/photos), so none is in this
// file. Only folders whose photos are of that event belong here. To add an event, add a line.
import { getEventMedia } from '../eventMedia.ts';
import { orientationSummary } from '../eventCollections.ts';
import { dayKey, daySpan, easternIso, shortDay } from './format.ts';
import type { PortalEvent } from './model.ts';

export type PastEntry = {
	id: string;
	/** What the event is called in MAIA People and on the calendars. */
	names: RegExp;
	title: string;
	/** First and last day. The term comes from the first. */
	from: string;
	to?: string;
	/** When it began, in Eastern time, for one that Past lists from here. */
	at?: string;
	place?: string;
	/** What it was, where the website has no summary of it. */
	about?: string;
	/** For organizers only. */
	organizers?: boolean;
	/** The entry it was part of. */
	part?: string;
	folder?: string;
	/** The photos shown in someone's history, by file name, the best first: up to five where it leads its term, three elsewhere. A group photo or a
	 * wide one comes first. */
	shots?: string[];
	/** Its entry on the public calendar, for the picture and the summary the website has. */
	calendarId?: string;
	/** Not on any calendar, so Past lists it from here. */
	unlisted?: boolean;
	/** Several events in one line, such as a term's workshops, whose photos share a folder and do not say which one they are
	 * from. Each keeps its own dates in someone's history, and the photos are shown with one of them. */
	several?: boolean;
};

export const PAST_EVENTS: PastEntry[] = [
	{ id: 'picnic-2023', names: /\bpicnic\b/i, title: 'Picnic', from: '2023-04-16', folder: 'Picnic 4/16/23', shots: ['IMG_5094.jpg'], unlisted: true },
	{ id: 'summer-outing-2023', names: /\bouting\b/i, title: 'Summer Outing', from: '2023-06-19', folder: 'Summer Outing 6/19/23', shots: ['Summer Outing 3.jpg', 'Summer Outing 1.jpg', 'Summer Outing 5.jpg'], unlisted: true },
	{ id: 'board-games-2023', names: /\bboard games?\b/i, title: 'Board Game Social', from: '2023-12-03', folder: 'Board Game Social 12/3/23', shots: ['IMG_1368.jpg'], unlisted: true },
	{ id: 'sipb-debate-2025', names: /\bdebate\b/i, title: 'SIPB AI Debate', from: '2025-01-21', folder: 'SIPB AI Debate 1/21/25', shots: ['PXL_20250122_020450104.jpg'], unlisted: true },
	{ id: 'caip-2025', names: /\bCAIP\b|\bcongressional exhibition\b/i, title: 'CAIP DC Trip', from: '2025-02-23', to: '2025-02-24', place: 'Washington, DC', folder: 'CAIP DC Trip', shots: ['PXL_20250224_185835809.jpg', 'PXL_20250224_185847566.jpg', 'IMG_4404.jpeg', 'PXL_20250224_185915491.jpg', 'IMG_9115.JPG'], unlisted: true },
	{ id: 'workshops-sp25', names: /\bworkshops?\b/i, title: 'Spring Workshops', from: '2025-03-28', to: '2025-04-13', place: 'Essex Woods', folder: 'AISST x MAIA Workshops Spring 2025', shots: ['workshop-group.jpg', 'speaker-session.jpg', 'workshop-discussion.jpg', 'campfire.jpg', 'nature.jpg'], several: true },
	{ id: 'board-games-2025', names: /\bboard games?\b/i, title: 'Board Game Social', from: '2025-10-01', folder: 'Member Socials Fall 2025', shots: ['Board Games 10/1 IMG_3807.jpg'], unlisted: true },
	{ id: 'ice-cream-2025', names: /\bice cream\b/i, title: 'Ice Cream Social', from: '2025-10-10', folder: 'Member Socials Fall 2025', shots: ['Ice Cream 10/10 IMG_3908.jpg'], unlisted: true },
	{ id: 'workshops-fa25', names: /\bworkshops?\b/i, title: 'Fall Workshops', from: '2025-11-07', to: '2025-11-16', place: 'Essex Woods', folder: 'AISST x MAIA Workshops Fall 2025', shots: ['2025workshop.JPG'], several: true },
	{ id: 'retreat-sp26', names: /\bretreat\b/i, title: 'Organizer Retreat', from: '2026-02-06', to: '2026-02-08', folder: 'Organizer Retreat Feb 2026', shots: ['IMG_0166.jpg', 'IMG_0171.jpg', 'Retreat 2026-02-06 1.jpg', 'IMG_0158.jpg', '20260206_232117.jpg'], organizers: true, unlisted: true },
	{ id: 'bostrom-2026', names: /\bbostrom\b/i, title: 'Nick Bostrom and Max Tegmark', from: '2026-02-12', folder: 'Nick Bostrom Talk 2/12', shots: ['PXL_20260212_222822612.jpg', 'PXL_20260212_215536816.jpg', 'PXL_20260212_222849316.jpg'], calendarId: '5lq1ffguo8nlpvv6vfn4a1nn44' },
	{ id: 'tabling-2026', names: /\btabling\b/i, title: 'Tabling in Lobby 10', from: '2026-02-18', folder: 'AISF Tabling 2/18', shots: ['20260218_125135.jpg', 'IMG_1803.jpg'], calendarId: 'f5lhnv8of6pgjn7vqria8psllc' },
	// Its folder holds videos only. A member meeting in April had Tegmark too, under another name.
	{ id: 'tegmark-2026', names: /^(talk with )?max tegmark( talk)?$/i, title: 'Max Tegmark', from: '2026-02-19', folder: 'Max Tegmark Talk 2/19', calendarId: '4gkbk3ftq8peoqse7jio33eaa9' },
	{ id: 'transluce-2026', names: /\btransluce\b/i, title: 'Transluce Party', from: '2026-02-27', folder: 'Transluce Party 2/27', shots: ['IMG_5284.jpg'], unlisted: true },
	{ id: 'cpw-bagels-2026', names: /\bbagels\b/i, title: 'Bagels on Kresge', from: '2026-04-16', folder: 'CPW 2026', shots: ['IMG_0328.jpg'], calendarId: 'up63jilcdd95uijsr8omes9v9k' },
	{ id: 'cpw-bon-me-2026', names: /\bbon me\b/i, title: 'Bon Me Food Truck at CPW', from: '2026-04-17', folder: 'CPW 2026', shots: ['PXL_20260417_203552880.jpg', 'PXL_20260417_203609486.jpg', 'PXL_20260417_203527675.jpg'], calendarId: '10npmtes54dj298dqlmks4f49k' },
	{ id: 'cpw-midway-2026', names: /\bmidway\b/i, title: 'CPW Midway', from: '2026-04-18', folder: 'CPW 2026', shots: ['IMG_2417.jpg', 'PXL_20260418_171643663.jpg', 'IMG_2410.jpg'], calendarId: 'ihbf247eorb6sscc2g5lmfiqsc' },
	{ id: 'bobu-2026', names: /\bbobu\b/i, title: 'Andreea Bobu', from: '2026-04-22', folder: 'Andreea Bobu Talk 4/22', shots: ['PXL_20260422_220929247.jpg', 'PXL_20260422_220927069.jpg'], calendarId: 'maia-archive-2f07819f618e0d9abb5e3cb65b650ad3' },
	{ id: 'summer-workshop-2026', names: /\bworkshop\b/i, title: 'Summer Workshop', from: '2026-08-28', to: '2026-08-30', place: 'Essex Woods', folder: 'AISST x MAIA Workshop 8/28', shots: ['0fe4faed-f511-4f58-bb40-12cef6fe87ed.jpg', 'P1013233.JPG', 'IMG_6243.jpg', '9ce10080-e83c-4f45-becb-157cf4456de3.jpg', 'IMG_6134.jpg'], calendarId: 'maia-archive-ca2869a6e8b429f9d52e4757a70b52dd' },
	{ id: 'orientation-2026', names: /^orientation\b/i, title: 'Orientation 2026', from: '2026-09-02', to: '2026-09-08', folder: 'Orientation 2026' },
	{ id: 'midway-2026', names: /\bmidway\b|^club fair\b/i, title: 'Midway', from: '2026-09-04', part: 'orientation-2026', folder: 'Midway 9/4', shots: ['IMG_4433.HEIC', 'IMG_4423.HEIC', 'IMG_5056.HEIC', 'IMG_4466.HEIC', 'IMG_4441.HEIC'], calendarId: '2imhqm5t4ptse1lu2r1t0q423p' },
	// The folder's name says 9/10, but the social and its photos are from September 4.
	{ id: 'rooftop-2026', names: /\brooftop\b/i, title: 'Rooftop Garden Social', from: '2026-09-04', part: 'orientation-2026', folder: 'Rooftop Social 9/10', shots: ['IMG_5088.HEIC', 'IMG_5092.HEIC'], calendarId: '7e81i63hh3mg753dh2ar60bq81' },
	{ id: 'climbing-2026', names: /\bclimbing\b/i, title: 'Rock Climbing', from: '2026-09-05', part: 'orientation-2026', folder: 'Climbing 9/5', shots: ['IMG_4521.HEIC', 'IMG_4482.HEIC', 'IMG_4492.HEIC', 'IMG_4502.HEIC'], calendarId: '545d2vne11hmvund2no6csn2fd' },
	{ id: 'openai-incident-2026', names: /\bopenai\b.*\bincident\b/i, title: 'OpenAI Hacking Incident Explained', from: '2026-09-05', part: 'orientation-2026', folder: 'OpenAI Incident 9/5', shots: ['IMG_4580.HEIC', 'IMG_4577.HEIC', 'IMG_4599.HEIC'], calendarId: '5oa8mnfra5idfaeotp3g5s0clc' },
	{ id: 'tabletop-2026', names: /\btabletop\b/i, title: 'AGI Tabletop Exercises', from: '2026-09-06', part: 'orientation-2026', calendarId: '7ncgb2npn6k3ipn5atj981hs56' },
	{ id: 'cruise-2026', names: /\bcruise\b/i, title: 'Sunset Cruise', from: '2026-09-07', part: 'orientation-2026', folder: 'Sunset Cruise 9/7', shots: ['IMG_4620.heic', 'IMG_5181.HEIC', 'IMG_5177.HEIC', 'IMG_5199.HEIC', 'IMG_5170.HEIC'], calendarId: '6ja895bhclgqneiankcah6ugl0' },
	{ id: 'grad-fair-2026', names: /\bgrad(uate)?\b.*\b(tabling|fair)\b/i, title: 'Graduate Resource Fair', from: '2026-09-08', part: 'orientation-2026', folder: 'Graduate Club Fair 9/8', shots: ['IMG_4626.HEIC', 'IMG_4625.HEIC', 'IMG_4630.HEIC'], calendarId: '048peimga0769t74arerciidtn' },
	{ id: 'retreat-fa26', names: /\bretreat\b/i, title: 'Organizer Retreat', from: '2026-09-18', to: '2026-09-20', place: 'Fairlee, Vermont', folder: 'Organizer Retreat 2026', shots: ['IMG_1543.JPG', 'IMG_9044.jpeg', 'IMG_0449.jpg', 'IMG_1499.JPG', 'IMG_4685.HEIC'], organizers: true, unlisted: true },
	{ id: 'dwarkesh-2026', names: /\bdwarkesh\b/i, title: 'Dwarkesh Patel', from: '2026-09-23', folder: 'Dwarkesh Talk 9/23', shots: ['IMG_4748.HEIC', 'IMG_4750.HEIC', '20376eeb-c78d-467f-be42-6487673f6eb2.jpg'], unlisted: true },
	{ id: 'organizer-kickoff-fa26', names: /\borganizer (kickoff|meeting)\b/i, title: 'Fall Organizer Kickoff', from: '2026-09-24', at: '17:30', place: 'MAIA office', about: 'What MAIA is and how it runs, its theory of change, the fall programs and joining a team.', organizers: true, unlisted: true },
	{ id: 'casper-2026', names: /\b(casper|cas)\b/i, title: 'Stephen Casper', from: '2026-10-06', folder: 'Cas Talk 10/6', shots: ['Copy of IMG_1983.HEIC', 'Copy of IMG_1986.HEIC'] },
	{ id: 'lovely-2026', names: /\bgarrison lovely\b/i, title: 'Garrison Lovely', from: '2026-10-21', folder: 'Garrison Lovely 10/21', shots: ['IMG_4942.HEIC', 'IMG_6134.jpg', 'IMG_4934.HEIC'] },
	{ id: 'workshop-1-fa26', names: /\bworkshop 1\b/i, title: 'Workshop 1', from: '2026-11-06', to: '2026-11-08', unlisted: true },
	{ id: 'carson-2026', names: /\bbrad carson\b/i, title: 'Brad Carson', from: '2026-11-12', folder: 'Brad Carson 2026-11-12', shots: ['IMG_6617.jpg', 'IMG_6622.jpg'] },
	{ id: 'cbai-mixer-2026', names: /\bcbai\b/i, title: 'MAIA x CBAI Mixer', from: '2026-11-12', folder: 'MAIA x CBAI Mixer 11/12/26', shots: ['IMG_7265.JPG', 'IMG_7268.JPG', 'IMG_7263.JPG'], unlisted: true },
	{ id: 'workshop-2-fa26', names: /\bworkshop 2\b/i, title: 'Workshop 2', from: '2026-11-13', to: '2026-11-15', folder: 'AISST x MAIA Workshop 2 11/13', shots: ['Workshop 2 2026-11-15 17.13.36.jpg', 'Workshop 2 2026-11-15 16.20.02.jpg', 'Workshop 2 2026-11-14 16.32.47.jpg', 'Workshop 2 2026-11-15 16.42.01.jpg', 'Workshop 2 2026-11-15 16.45.18.jpg'], unlisted: true },
	{ id: 'steinhardt-2026', names: /\bsteinhardt\b/i, title: 'Jacob Steinhardt', from: '2026-11-17', folder: 'Jacob Steinhardt 2026-11-17', shots: ['IMG_6758.jpg'], unlisted: true },
	{ id: 'jurkovic-2026', names: /\bjurkovic\b/i, title: 'Nikola Jurkovic', from: '2026-11-20', folder: 'Nikola Jurkovic 2026-11-20', shots: ['1000055858.jpg', 'IMG_6781.jpg'], unlisted: true },
	{ id: 'workshop-3-fa26', names: /\bworkshop 3\b/i, title: 'Workshop 3', from: '2026-11-20', to: '2026-11-22', folder: 'AISST x MAIA Workshop 3 11/20', shots: ['Workshop 3 Group Photo.jpg', 'Workshop 3 Talk 1.jpg', 'Workshop 3 Shore.jpg', 'Workshop 3 Talk 2.jpg', 'Workshop 3 Fire Pit.jpg'], unlisted: true }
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
	if (!entry.calendarId) return { about: entry.about };
	const event = { id: `${entry.calendarId}@google.com`, title: entry.title, start: entry.from, kind: 'event' as const };
	const media = getEventMedia(event);
	return { about: orientationSummary(event), ...(media ? { image: { src: media.imageUrl, alt: media.imageAlt } } : {}) };
}

/** Events with the ones no calendar has. */
export const withUnlisted = (events: PortalEvent[]): PortalEvent[] => [
	...events,
	...PAST_EVENTS.filter(entry => entry.unlisted && !events.some(event => entryOf(event.title, { day: dayKey(event.start) }) === entry)).map((entry): PortalEvent => ({
		id: `past:${entry.id}`, title: entry.title, start: entry.at ? easternIso(entry.from, entry.at) : entry.from, ...(entry.to ? { end: entry.to } : {}), ...(entry.place ? { location: entry.place } : {}), audience: entry.organizers ? 'organizers' : 'everyone', ...(entry.about ? { description: entry.about } : {}), source: 'calendar'
	}))
];

type DriveFolder = { id: string; name: string; parent?: string };
const plain = (name: string) => name.replace(/\s+/g, ' ').trim().toLowerCase();

/** Each entry's folder: only folders inside a "MAIA Photos …" one, and only where one folder has the name. A renamed
 * folder is not found until its line above is changed. */
function foldersOf(folders: DriveFolder[]): Map<string, DriveFolder> {
	const photos = folders.filter(folder => above(folders, folder.parent).some(up => /^MAIA Photos\b/i.test(up.name)));
	return new Map(PAST_EVENTS.flatMap((entry): [string, DriveFolder][] => {
		const found = entry.folder ? photos.filter(folder => plain(folder.name) === plain(entry.folder!)) : [];
		return found.length === 1 ? [[entry.id, found[0]]] : [];
	}));
}
/** A folder and those it is in. */
function above(folders: DriveFolder[], id?: string): DriveFolder[] {
	const line: DriveFolder[] = [];
	for (let up = folders.find(folder => folder.id === id); up && line.length < 10; up = folders.find(folder => folder.id === up!.parent)) line.push(up);
	return line;
}
/** The address of each entry's photos. */
export const photoLinks = (folders: DriveFolder[]): Record<string, string> =>
	Object.fromEntries([...foldersOf(folders)].map(([id, folder]) => [id, `https://drive.google.com/drive/folders/${folder.id}`]));

type DriveFile = { id: string; name: string; parents?: string[] };
/** The files of each entry's `shots`, in their order. One counts only inside the entry's own folder. */
export function shotFiles<T extends DriveFile>(folders: DriveFolder[], files: T[]): Record<string, T[]> {
	const own = foldersOf(folders);
	return Object.fromEntries(PAST_EVENTS.flatMap(entry => {
		const folder = own.get(entry.id);
		if (!folder || !entry.shots) return [];
		const inside = files.filter(file => above(folders, file.parents?.[0]).includes(folder));
		const found = entry.shots.flatMap(name => inside.find(file => file.name.trim() === name) ?? []);
		return found.length ? [[entry.id, found]] : [];
	}));
}
