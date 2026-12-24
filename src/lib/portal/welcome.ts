// The welcome shown the first time someone opens a project or a program: what it is, where it talks and
// keeps its files, its documents, and then the page guide. Pressing Guide on the page shows it again.
import { slackUrl, type Database, type Person, type Project } from './model.ts';
import { MAIN_AREA, areasOf, canSeeProject, channelsOf, otherPages, overviewOf, placeLine } from './projects.ts';
import { runsAisf } from './aisf.ts';
import { MEETINGS_PER_MONTH, seesMeetings } from './meetings.ts';
import { SITE } from './site.ts';
import { WEEKDAYS, clock } from './format.ts';
import { bookUrl } from './handbook.ts';
import { eventsOpen, handbookOpen } from './opening.ts';
import { yearLabel } from './studies.ts';
import { majorLabel } from './courses.ts';

export type Place = { icon: string; title: string; detail: string; href: string };
export type Member = { id: string; name: string; part: string; detail: string };
/** `notes`: the Overview notes, as Markdown, without the line that repeats the description. */
export type Space = { id: string; icon: string; name: string; about: string; role: string; notes: string; places: Place[]; people: Member[] };

const PAGE_ICONS: Record<string, string> = { notes: 'fa-regular fa-file-lines', table: 'fa-solid fa-table', form: 'fa-regular fa-rectangle-list', chart: 'fa-solid fa-chart-simple' };
const host = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
const linkIcon = (url: string) =>
	/docs\.google\.com\/spreadsheets/.test(url) ? 'fa-solid fa-table' : /docs\.google\.com/.test(url) ? 'fa-regular fa-file-lines' : /airtable\.com/.test(url) ? 'fa-solid fa-table-cells' : 'fa-solid fa-globe';
/** The handbook, for whoever is shown it. */
const handbook = (person: Person): Place[] => (handbookOpen(person) ? [{ icon: 'fa-solid fa-book', title: 'Handbook', detail: 'Programs and events', href: bookUrl('programs') }] : []);
function member(d: Database, id: string, part: string): Member | undefined {
	const person = d.people.find(p => p.id === id);
	if (!person) return undefined;
	const detail = [person.year ? yearLabel(person.year) : '', person.course ? majorLabel(person.course) : ''].filter(Boolean).join(', ');
	return { id, name: person.name, part, detail };
}
const people = (rows: (Member | undefined)[]) => [...new Map(rows.filter((row): row is Member => !!row).map(row => [row.id, row])).values()];

const slack = (name: string, id?: string): Place => ({ icon: 'fa-brands fa-slack', title: 'Slack', detail: '#' + name, href: id ? slackUrl(id) : 'https://slack.com/app_redirect?channel=' + encodeURIComponent(name) });

function project(d: Database, person: Person, item: Project): Space {
	const program = item.tool === 'activity';
	const lead = item.leadIds.includes(person.id);
	const on = item.contributorIds.includes(person.id);
	const role = program ? (lead ? 'You facilitate' : on ? 'You take part' : '') : lead ? 'You lead this project' : on ? `You’re on this project${item.parts?.length ? `: ${placeLine(item, person.id).toLowerCase()}` : ''}` : '';
	const places: Place[] = [];
	for (const channel of channelsOf(item)) places.push(slack(channel.name, channel.id));
	if (item.facts?.drive) places.push({ icon: 'fa-brands fa-google-drive', title: 'Drive', detail: `${item.name} folder`, href: item.facts.drive });
	for (const area of areasOf(item)) if (area.id !== MAIN_AREA && area.drive) places.push({ icon: 'fa-brands fa-google-drive', title: 'Drive', detail: `${area.name} folder`, href: area.drive });
	for (const [title, href] of [['Briefs and Updates', item.facts?.doc], ['Planning Doc', item.facts?.plan]]) if (title && href) places.push({ icon: 'fa-regular fa-file-lines', title, detail: 'Google Doc', href });
	// Links kept on the project, and the documents its Overview notes link to.
	const notes = overviewOf(item)?.body ?? '';
	const linked = [...item.links, ...[...notes.matchAll(/\[([^\]\n]{1,80})\]\((https?:\/\/[^)\s]+)\)/g)].map(([, label, url]) => ({ label, url }))];
	for (const link of linked) places.push({ icon: linkIcon(link.url), title: link.label, detail: host(link.url), href: link.url });
	for (const page of otherPages(item, person)) places.push({ icon: PAGE_ICONS[page.kind] ?? 'fa-regular fa-file', title: page.title, detail: 'Page', href: `/portal/projects/${item.id}/?page=${page.id}` });
	places.push(...handbook(person));
	const about = item.summary || notes.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[#*_>`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 240);
	const rest = notes.split(/\n{2,}/).filter((block, i) => !(i === 0 && block.trim() === item.summary.trim())).join('\n\n').trim();
	const current = (ids: string[]) => ids.filter(id => !item.inactiveIds.includes(id));
	const team = people([
		...current(item.leadIds).map(id => member(d, id, program ? 'Facilitator' : placeLine(item, id))),
		...current(item.contributorIds).map(id => member(d, id, program ? 'Taking part' : placeLine(item, id)))
	]);
	return { id: item.id, icon: item.icon, name: item.name, about, role, notes: rest, places: [...new Map(places.map(p => [p.href, p])).values()], people: team };
}

function aisf(d: Database, person: Person): Space {
	const cohort = d.cohorts.find(c => c.id === person.cohortId);
	const runs = d.cohorts.filter(c => c.facilitatorIds.includes(person.id));
	const places: Place[] = [];
	if (cohort?.channels?.cohort) places.push(slack(cohort.channels.cohort.name, cohort.channels.cohort.id));
	for (const c of runs) {
		if (c.channels?.cohort) places.push(slack(c.channels.cohort.name, c.channels.cohort.id));
		if (c.channels?.facilitators) places.push(slack(c.channels.facilitators.name, c.channels.facilitators.id));
	}
	const facilitation = runsAisf(d, person) ? d.projects.find(p => p.tool === 'aisf' && canSeeProject(p, person)) : undefined;
	// With roles, the facilitators' own channel.
	const theirs = facilitation && (facilitation.parts?.find(part => part.id === 'facilitator')?.slack ?? (facilitation.parts?.length ? undefined : channelsOf(facilitation)[0]));
	if (theirs) places.push(slack(theirs.name, theirs.id));
	if (facilitation?.facts?.drive) places.push({ icon: 'fa-brands fa-google-drive', title: 'Drive', detail: 'AISF folder', href: facilitation.facts.drive });
	places.push({ icon: 'fa-solid fa-book-open', title: 'Curriculum', detail: 'mitaialignment.org', href: `${SITE}/aisf/` });
	places.push(...handbook(person));
	const role = cohort ? `Cohort ${cohort.id}, ${WEEKDAYS[cohort.day]}s at ${clock(cohort.time)}${cohort.room ? ', ' + cohort.room : ''}` : runs.length ? `You facilitate ${runs.length === 1 ? 'cohort ' + runs[0].id : 'cohorts ' + runs.map(c => c.id).join(' and ')}` : '';
	// A fellow sees their cohort; a facilitator, the cohorts they run.
	const cohorts = cohort ? [cohort] : runs;
	const team = people(cohorts.flatMap(c => [
		...c.facilitatorIds.map(id => member(d, id, 'Facilitator')),
		...d.people.filter(p => p.cohortId === c.id).map(p => member(d, p.id, cohorts.length > 1 ? `Cohort ${c.id}` : 'Fellow'))
	]));
	return { id: 'aisf', icon: 'fa-solid fa-graduation-cap', name: 'AI Safety Fundamentals', about: 'Eight weeks of readings and weekly cohort sessions, each led by a facilitator.', role, notes: '', places: [...new Map(places.map(p => [p.href, p])).values()], people: team };
}

const meetings = (person: Person): Space => ({
	id: 'meetings', icon: 'fa-solid fa-calendar-check', name: 'Member Meetings',
	about: `Discussion meetings for active members, ${['', 'one', 'two', 'three', 'four'][MEETINGS_PER_MONTH] ?? MEETINGS_PER_MONTH} a month, in the office or a room on campus.`,
	role: '', notes: '', people: [], places: [...(eventsOpen(person) ? [{ icon: 'fa-regular fa-calendar', title: 'Events', detail: 'Register for a section', href: '/portal/events/' }] : []), ...handbook(person)]
});

/** The project or program the page belongs to, or nothing on any other page. */
export function spaceFor(d: Database, person: Person, url: URL): Space | null {
	const path = url.pathname;
	const match = path.match(/^\/portal\/projects\/([^/]+)\/$/);
	if (match && !url.searchParams.get('page')) {
		const item = d.projects.find(p => p.id === match[1]);
		return item && item.status === 'active' && canSeeProject(item, person) ? project(d, person, item) : null;
	}
	if (path === '/portal/aisf/' && (person.cohortId || runsAisf(d, person))) return aisf(d, person);
	if (path === '/portal/meetings/' && seesMeetings(person)) return meetings(person);
	return null;
}

/** The guide a page belongs to. Every project page works the same way, so doing the guide on one covers them all. */
export const guideOf = (space: Space) => (space.id === 'aisf' || space.id === 'meetings' ? space.id : 'project');
/** Kept with the account (`person.dismissed`), so a guide done on a laptop does not start again on a phone. */
export const guideKey = (guide: string) => `guide:${guide}`;
export const guided = (person: Person, guide: string) => !!person.dismissed?.includes(guideKey(guide));
