import { getEventAttendance } from './eventAttendance';
import { ORIENTATION_2026_RSVP_EVENTS } from './eventCollections';
import { partifulPage } from './eventMedia';

// Public RSVP links omitted from calendar entries. Keep dates in the public calendar.
export const EVENT_SOURCE_LINKS: Record<string, string> = {
 // Tony Wang, October 14: published by the organizer in MAIA's public announcement.
 '3rcinot6atl76jebms0bq18ah5@google.com': 'https://partiful.com/e/Me1ybj7A288k91zsYibJ'
};

// Pages of past events that MAIA announced to its own members. The portal links them; the public Events page does not.
const MEMBER_SOURCE_LINKS: Record<string, string> = {
 '4j1b8g7efvipn329qpj21iar0l@google.com': 'https://partiful.com/e/KtZt5wAY5DTTKFnQLBed',
 'kj5c2fh2qesgiqcvttefo6perc@google.com': 'https://partiful.com/e/bmQv2uQLiKKKPgVF0wEU',
 '25o7sn6dn74nmd78771pmeteea@google.com': 'https://partiful.com/e/YArUTkhf4dCJKjo02Ejr',
 '4gkbk3ftq8peoqse7jio33eaa9@google.com': 'https://luma.com/9uq07vku',
 '5lq1ffguo8nlpvv6vfn4a1nn44@google.com': 'https://luma.com/481vlkkx',
 'maia-archive-2f07819f618e0d9abb5e3cb65b650ad3@mitaialignment.org': 'https://luma.com/jzn4bgy9'
};

/** An event's own Partiful or Luma page where the calendar entry has no link: a verified override, the orientation list, or
 * the page its turnout or picture was taken from. Matched by calendar id only, never by title. */
export function eventLink(event: { id: string; title: string; start: string }): string | undefined {
 const uid = event.id.split('/')[0];
 const source = getEventAttendance(event)?.sourceUrl;
 return EVENT_SOURCE_LINKS[uid] ?? MEMBER_SOURCE_LINKS[uid] ?? ORIENTATION_2026_RSVP_EVENTS.find(item => item.calendarId === uid)?.href
  ?? (source && /^https:\/\/(partiful\.com|luma\.com|lu\.ma)\//.test(source) ? source : undefined) ?? partifulPage(event.id);
}
