import { getEventAttendance } from './eventAttendance';
import { ORIENTATION_2026_RSVP_EVENTS } from './eventCollections';
import { partifulPage } from './eventMedia';

// Public RSVP links omitted from calendar entries. Keep dates in the public calendar.
export const EVENT_SOURCE_LINKS: Record<string, string> = {
 // Tony Wang, October 14: published by the organizer in MAIA's public announcement.
 '3rcinot6atl76jebms0bq18ah5@google.com': 'https://partiful.com/e/Me1ybj7A288k91zsYibJ'
};

/** An event's own Partiful or Luma page where the calendar entry has no link: a verified override, the orientation list, or
 * the page its turnout or picture was taken from. Matched by calendar id only, never by title. */
export function eventLink(event: { id: string; title: string; start: string }): string | undefined {
 const uid = event.id.split('/')[0];
 const source = getEventAttendance(event)?.sourceUrl;
 return EVENT_SOURCE_LINKS[uid] ?? ORIENTATION_2026_RSVP_EVENTS.find(item => item.calendarId === uid)?.href
  ?? (source && /^https:\/\/(partiful\.com|luma\.com|lu\.ma)\//.test(source) ? source : undefined) ?? partifulPage(event.id);
}
