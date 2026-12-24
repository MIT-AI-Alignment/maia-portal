// What Atlas may look up and change when someone asks it something in Slack (server/portal/ask.ts holds the
// conversation). Everything starts from the asker's own view of the portal (view.ts) and is cut down again by
// where they asked (`narrow`), because a reply in a channel is read by everyone in it:
//   own      a direct message: everything the portal shows them
//   exec     exec's private channel, asked by an exec: everything exec share, without what is only the asker's
//   project  a channel linked to a project: that project and nothing else
//   public   any other channel: public events, the forms and the handbook
// A change is never made by Claude. `propose` checks it against the portal's own rules and gives back a button;
// the change happens when the asker presses it (atlas.ts, `pressed`).
import { ACTIONS, type Ctx } from './actions.ts';
import { activity } from './activity.ts';
import { WEEKS, attended, undecidedApplications } from './aisf.ts';
import { clock, day, dayKey, longDay, shortDay, when, WEEKDAYS } from './format.ts';
import { EXEC_ATLAS } from './execNotes.ts';
import { FORMS } from './forms.ts';
import { rank, shortTerm } from './history.ts';
import { decided } from './memberApps.ts';
import { ROLES, can, currentWeek, directsAisf, isExample, slackUrl, roleLabel, standing, type Database, type Feedback, type Person, type PortalEvent, type Project } from './model.ts';
import { PORTAL_FORMS } from './portalForms.ts';
import { areaOf, automatic, canSeeProject, channelsOf, leadsProject, onProject } from './projects.ts';
import { hasPulse, pulseName, pulseNow, pulses } from './pulse.ts';
import { isMeeting } from './meetings.ts';
import { MEETINGS_OPEN, eventsOpen, formOpenOutside, notOpen } from './opening.ts';
import { stageOf } from './reviewStage.ts';
import { overTime, semesterName, type Asked } from './atlasHistory.ts';
import { admin, aisfApplications, aisfFellows, aisfRatings, eventPeople, forum, hours, meetups, memberMeetings, profile, recentActivity, type Ask, type Extra } from './atlasPages.ts';
import type { Deed } from './notices.ts';

export type Scope = { kind: 'own' } | { kind: 'exec' } | { kind: 'project'; ids: string[]; open: boolean } | { kind: 'public' };
export type Channel = { id: string; name?: string; private?: boolean; dm?: boolean };

/** Who Atlas answers for now: exec. Anyone else's message gets no reply. */
export const answered = (person: Person | undefined) => !!person && can(person.role, 'approvals');

/** Exec's own channels in Slack, by id: #exec-atlas, #exec-fall-26 and #exec-sp27. A new one is added here. */
export const EXEC_CHANNELS: readonly string[] = [EXEC_ATLAS, 'C0BSKQU248H', 'C0CUR5ZB3FT'];

/** Where a question was asked, as what may be said there. Exec's channel is a private one in EXEC_CHANNELS;
 * asked by anyone who is not exec, it counts as any other channel. */
export function scopeOf(all: Database, person: Person | undefined, channel: Channel): Scope {
	if (channel.dm) return { kind: 'own' };
	if (person && channel.private && EXEC_CHANNELS.includes(channel.id) && can(person.role, 'approvals')) return { kind: 'exec' };
	const linked = all.projects.filter(p => p.status === 'active' && !isExample(p.id) && channelsOf(p).some(one => (one.id ? one.id === channel.id : !!channel.name && one.name === channel.name)));
	return person && linked.length ? { kind: 'project', ids: linked.map(p => p.id), open: !channel.private } : { kind: 'public' };
}

/** The asker's view, cut down to what may be said where they asked. */
export function narrow(all: Database, person: Person, scope: Scope): Database {
	if (scope.kind === 'own') return all;
	// Others than exec read every channel but exec's own.
	const d = MEETINGS_OPEN || scope.kind === 'exec' ? all : { ...all, events: all.events.filter(event => !isMeeting(event)) };
	// Never said in a channel, whoever asks: what is only the asker's.
	const shared: Database = { ...d, thanks: [], meetings: [], rounds: [], forecasts: [], polls: [], people: d.people.map(({ phone: _phone, dietary: _dietary, card: _card, dismissed: _dismissed, inviteEmail: _invite, ...p }) => p) };
	if (scope.kind === 'exec') return {
		...shared, projects: d.projects.filter(p => p.visibility !== 'private'),
		// The forum and the pairing rounds are open to all of exec. Which answer is the asker's, and their own one-on-ones, are not.
		forecasts: d.forecasts, rounds: d.rounds,
		polls: d.polls.map(p => ({ ...p, votes: Object.fromEntries(Object.values(p.votes).map((option, i) => [`answer-${i}`, option])) })),
		meetings: d.meetings.filter(m => m.roundId).map(({ note: _note, place: _place, at: _at, ...m }) => m)
	};
	const none: Database = {
		...shared, people: [], events: d.events.filter(e => e.audience === 'everyone'), rsvps: {}, checkins: {}, hearts: {}, posts: [], annotations: [], comments: [], questions: [],
		cohorts: [], applications: [], forms: [], register: [], standouts: [], reflections: [], switches: [], membership: [], projects: [], feedback: []
	};
	if (scope.kind === 'public') return none;
	const projects = d.projects.filter(p => scope.ids.includes(p.id) && (!scope.open || p.visibility === 'members')).map(p => ({
		...p,
		// Pages for the leads alone stay out of the channel, and so do links for organizers. A public channel gets neither pages nor links.
		pages: scope.open ? [] : p.pages.filter(page => !page.leadsOnly),
		links: scope.open ? [] : p.links.filter(link => !link.organizersOnly),
		requestIds: [], facts: p.facts && { slack: p.facts.slack, slackId: p.facts.slackId, ...(scope.open ? {} : { drive: p.facts.drive }) },
		// Updates are for organizers, so a public channel gets none of them.
		...(scope.open ? { updates: undefined, parts: p.parts?.map(({ drive: _drive, ...part }) => part) } : {})
	}));
	const on = new Set(projects.flatMap(p => [...p.leadIds, ...p.contributorIds, ...p.log.map(entry => entry.authorId)]));
	const events = scope.open ? none.events : d.events.filter(e => e.audience === 'everyone' || (scope.ids.includes(e.projectId ?? '') && e.audience !== 'exec'));
	// What a team's private channel was already told: feedback on its project and comments on its events.
	const feedback = scope.open ? [] : d.feedback.filter(f => scope.ids.includes(f.projectId ?? '') || events.some(e => e.id === f.eventId && scope.ids.includes(e.projectId ?? '')));
	return { ...none, projects, events, feedback, people: shared.people.filter(p => on.has(p.id)).map(p => ({ ...p, bio: undefined, history: undefined, contactEmail: undefined })) };
}

/** The portal's forms and what each asks for, for anyone. Read from the forms themselves, so it is always current. */
export const formLines = (origin: string) => FORMS.map(form => {
	const url = form.url.startsWith('/') ? `${origin}${form.url}` : form.url;
	const asks = PORTAL_FORMS[form.id]?.fields.filter(field => !field.guest).map(field => {
		const options = field.options && field.options.length <= 6 ? ` (${field.options.join(' / ')})` : '';
		return `${field.label}${options}${field.optional ? ' [optional]' : ''}`;
	});
	return `- ${form.label}: ${form.about}. ${!formOpenOutside(form.id) ? 'For organizers and exec for now. It is not open to anyone else yet.' : form.members ? 'For members, organizers and exec.' : 'For anyone in the portal.'} ${url}${asks?.length ? `\n  It asks for: ${asks.join('; ')}` : ''}`;
}).join('\n');

const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max)}…` : text);
const names = (d: Database) => (id: string) => d.people.find(p => p.id === id)?.name ?? 'someone';
const count = (list: string[]) => Object.entries(list.reduce<Record<string, number>>((all, item) => ({ ...all, [item]: (all[item] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1]).map(([item, n]) => `${item} ${n}`).join(', ');

/** The one thing a name means: the one called exactly that, or the only one whose name holds it. Otherwise says why not. */
function pick<T extends { name: string }>(list: T[], wanted: unknown, what: string): T | string {
	const query = typeof wanted === 'string' ? wanted.trim().replace(/^[#@]/, '').toLowerCase() : '';
	if (!query) return `Say which ${what}.`;
	const exact = list.filter(item => item.name.toLowerCase() === query);
	const found = exact.length ? exact : list.filter(item => item.name.toLowerCase().includes(query));
	if (found.length === 1) return found[0];
	return found.length ? `More than one ${what} fits: ${found.slice(0, 8).map(item => item.name).join(', ')}. Ask which.` : `No ${what} called that can be seen from here.`;
}

// --- Looking things up -----------------------------------------------------------

/** Membership applications: how the whole round stands, or one applicant. */
function membership(d: Database, person: Person, scope: Scope, origin: string, wanted?: string, now = new Date()): string {
	const list = d.membership.filter(m => !isExample(m.id) && !isExample(m.personId));
	if (scope.kind !== 'own' && scope.kind !== 'exec') return 'Membership applications are not discussed in this channel. Exec can ask in the exec channel, anyone in a direct message.';
	const exec = can(person.role, 'approvals');
	const name = names(d);
	const cohort = (id?: string) => d.people.find(p => p.id === id)?.cohortId;
	if (wanted?.trim()) {
		const m = pick(list, wanted, 'applicant');
		if (typeof m === 'string') return exec ? m : `${m} Nobody is shown their own application or how it stands: exec email every decision.`;
		const lines = [`${m.name}: applied ${shortDay(m.at)}, ${m.status === 'pending' ? 'awaiting a decision' : m.status === 'approved' ? 'accepted' : 'not accepted'}.`];
		if (exec) {
			lines.push(`Review status: ${stageOf(m)}. Decision: ${m.airtable?.final ?? 'none'}. Decision email: ${m.airtable?.emailedAt ? `sent ${shortDay(m.airtable.emailedAt)}` : 'not sent'}.`);
			lines.push(m.reviews.length ? `Exec reviews: ${m.reviews.map(r => `${name(r.by)}: ${r.stance}${r.note ? ` (${cut(r.note, 300)})` : ''}`).join('; ')}` : 'No exec reviews yet.');
			if (m.airtable?.flag) lines.push(`Flagged: ${m.airtable.flag}`);
		}
		if (m.personId !== person.id && m.context?.length) lines.push(`Facilitator feedback: ${m.context.map(c => `${name(c.by)}: ${cut(c.note ?? 'ratings only', 300)}`).join('; ')}`);
		// The rest is what the application's page shows this person: the view has already taken out what it doesn't.
		const held = m.airtable;
		if (held?.year || held?.major || held?.school) lines.push(`Studies: ${[held.school, held.year, held.major].filter(Boolean).join(', ')}.`);
		if (held?.interests?.length) lines.push(`Said: ${held.interests.map(([asked, said]) => `${asked}: ${said}`).join('; ')}.`);
		if (held?.past?.length) lines.push(`Before: ${held.past.map(p => `${p.what} ${shortTerm(p.when)}${p.note ? ` (${p.note})` : ''}`).join('; ')}.`);
		if (held?.notes) lines.push(`Shared notes: ${cut(held.notes, 800)}`);
		if (held?.interview) lines.push(`Interview notes: ${cut(held.interview, 1200)}`);
		if (m.ai) lines.push(`AI-writing check (Pangram): ${m.ai.label}, ${Math.round(m.ai.ai * 100)}% AI-written, ${Math.round(m.ai.assisted * 100)}% AI-assisted. The check can be wrong.`);
		lines.push(...m.answers.filter(one => one.text?.trim()).slice(0, 14).map(one => `${cut(one.label, 140)}: ${cut(one.text, 700)}`));
		lines.push(`Page: ${origin}/portal/membership/${exec ? '' : '?tab=fellows'}`);
		return lines.join('\n');
	}
	if (!exec) {
		return [
			'The asker is not exec, so they can only see the applications of fellows in a cohort they facilitate.',
			'If they ask about their own membership application: the portal and Atlas do not show anyone their own application or how it stands. Exec email every decision, and questions go to exec@mitaialignment.org.',
			...(list.length ? [`Their fellows' applications: ${list.map(m => `${m.name} (${m.status === 'pending' ? (m.context?.length ? 'feedback given, awaiting exec' : 'waiting on their feedback') : m.status === 'approved' ? 'accepted' : 'not accepted'})`).join('; ')}. ${origin}/portal/membership/?tab=fellows`] : [])
		].join('\n');
	}
	const pending = list.filter(m => m.status === 'pending');
	const set = pending.filter(m => decided(m.airtable?.final ?? '') !== 'pending');
	const open = pending.filter(m => !set.includes(m));
	const awaited = open.filter(m => cohort(m.personId) && !m.context?.length);
	const facilitators = d.cohorts.map(c => ({ c, n: awaited.filter(m => cohort(m.personId) === c.id).length })).filter(row => row.n);
	// Today and the six days before it, in Boston.
	const week = Array.from({ length: 7 }, (_, i) => dayKey(new Date(now.getTime() - (6 - i) * 864e5)));
	const lately = <T>(items: T[], at: (item: T) => string | undefined) => items.filter(item => { const day = at(item); return !!day && dayKey(day) >= week[0] && dayKey(day) <= week[6]; });
	const byDay = (days: string[]) => week.map(day => `${shortDay(day)} ${days.filter(one => dayKey(one) === day).length}`).join(', ');
	const came = lately(list, m => m.at);
	const before = list.filter(m => dayKey(m.at) < week[0] && dayKey(m.at) >= dayKey(new Date(now.getTime() - 13 * 864e5))).length;
	const given = lately(list.flatMap(m => m.reviews), r => r.at);
	const feedback = lately(list.flatMap(m => m.context ?? []), c => c.at);
	const told = lately(list, m => m.airtable?.emailedAt);
	const oldest = open.map(m => m.at).sort()[0];
	const decidedOnes = list.filter(m => m.status !== 'pending');
	const accepted = (some: typeof list) => some.filter(m => m.status === 'approved').length;
	const first = list.map(m => m.at).sort()[0];
	const months = [...new Set(list.map(m => dayKey(m.at).slice(0, 7)))].sort();
	const waits = decidedOnes.flatMap(m => (m.airtable?.emailedAt ? [Math.max(0, Math.round((Date.parse(dayKey(m.airtable.emailedAt)) - Date.parse(dayKey(m.at))) / 864e5))] : [])).sort((a, b) => a - b);
	return [
		`Applications on record: ${list.length}${first ? `, received from ${longDay(first)} to today (${[...new Set(months.map(month => semesterName(`${month}-28`)))].join(', ')})` : ''}. The portal holds no earlier ones: counts for earlier terms are in a document in the shared drive.`,
		`By the month they came in: ${months.map(month => { const some = list.filter(m => dayKey(m.at).startsWith(month)); return `${month}: ${some.length} received, ${accepted(some)} accepted, ${some.filter(m => m.status === 'declined').length} not accepted, ${some.filter(m => m.status === 'pending').length} open`; }).join('; ')}.`,
		...(decidedOnes.length ? [`Acceptance rate: ${Math.round((accepted(decidedOnes) / decidedOnes.length) * 100)}% of the ${decidedOnes.length} decided so far.${waits.length ? ` From applying to the decision email: ${waits[Math.floor(waits.length / 2)]} days in the middle case, ${waits[0]} at the fastest and ${waits[waits.length - 1]} at the slowest.` : ''}`] : []),
		...(decidedOnes.some(m => m.airtable?.final) ? [`Decisions as recorded: ${count(decidedOnes.map(m => m.airtable?.final || 'none recorded'))}. One that sends them to AISF counts as not accepted.`] : []),
		`Past 7 days (${shortDay(week[0])} to today):`,
		`- Applications received: ${came.length}, against ${before} in the 7 days before. By day: ${byDay(came.map(m => m.at))}.`,
		`- Exec reviews recorded: ${given.length}${given.length ? ` (${count(given.map(r => name(r.by)))}). By day: ${byDay(given.map(r => r.at))}` : ''}. A review made in Airtable counts on the day the portal first read it.`,
		`- Facilitator feedback given: ${feedback.length}. Decision emails sent: ${told.length}${told.length ? ` (${count(told.map(m => m.airtable?.final || (m.status === 'approved' ? 'accepted' : 'not accepted')))})` : ''}.`,
		`Awaiting a decision: ${open.length}${oldest ? `, the oldest from ${shortDay(oldest)}` : ''}.`,
		`- No exec review yet: ${open.filter(m => !m.reviews.length).length}. One review: ${open.filter(m => m.reviews.length === 1).length}. Two or more: ${open.filter(m => m.reviews.length > 1).length}.`,
		`- Not yet reviewed by the asker: ${undecidedApplications({ ...d, membership: open }, person)}.`,
		`- By review status: ${count(open.map(stageOf)) || 'none'}. Interviewing means a reviewer asked for an interview, Discussing that the exec reviews conflict, or someone set it.`,
		`- Waiting on facilitator feedback: ${awaited.length}${facilitators.length ? ` (${facilitators.map(({ c, n }) => `${c.id}, ${c.facilitatorIds.map(name).join(' and ')}: ${n}`).join('; ')})` : ''}.`,
		...(open.length ? [`Each one awaiting a decision, oldest first, for when they ask which: ${[...open].sort((a, b) => a.at.localeCompare(b.at)).slice(0, 120).map(m => `${m.name} (${shortDay(m.at)}, ${m.reviews.length ? `reviewed by ${m.reviews.map(r => name(r.by).split(' ')[0]).join(', ')}` : 'no exec review'})`).join('; ')}. For more on one, look it up by name.`] : []),
		`Decision set but email not sent: ${set.length}${set.length ? ` (${count(set.map(m => m.airtable?.final ?? ''))})` : ''}.`,
		`Decided and closed: ${decidedOnes.length} (accepted ${accepted(list)}, not accepted ${list.filter(m => m.status === 'declined').length}).`,
		`Flagged for exec to look at again: ${list.filter(m => m.airtable?.flag).length}.`,
		`Reviews by each exec, on applications awaiting a decision: ${d.people.filter(p => p.role === 'exec' && !isExample(p.id)).map(p => `${p.name} ${open.filter(m => m.reviews.some(r => r.by === p.id)).length} of ${open.length}`).join('; ')}.`,
		`Page: review applications ${origin}/portal/membership/ . Only if they ask for Airtable itself: https://airtable.com/app1M6JuPzwIFSo00/tblwEYXTh6rv378Ga`
	].join('\n');
}

/** Feedback on a project or comments on an event, newest first. */
function remarks(d: Database, list: Feedback[], heading: string): string[] {
	const name = names(d);
	return list.length ? [`${heading}, ${list.length} in all:`, ...list.slice(0, 15).map(f => `- ${f.at}, ${f.authorId ? name(f.authorId) : 'anonymous'}: ${cut(f.text, 500)}`)] : [];
}

/** The projects that can be seen from here, or one in full. */
function projects(d: Database, person: Person, scope: Scope, origin: string, wanted?: string, now = new Date()): string {
	const name = names(d);
	const live = d.projects.filter(p => p.status === 'active' || (p.status === 'proposed' && canSeeProject(p, person)));
	const url = (p: Project) => `${origin}/portal/projects/${p.id}/`;
	if (!wanted?.trim() && live.length !== 1) return live.length ? live.map(p =>
		`${p.name}${p.status === 'proposed' ? ' (proposed, waiting for exec)' : ''}: ${cut(p.summary, 160)} Leads: ${p.leadIds.map(name).join(', ') || 'none'}. ${p.contributorIds.length} others on it.${hasPulse(p) && pulseNow(p, now).late ? ` Its ${pulseNow(p, now).due} Biweekly Brief is late.` : ''} ${url(p)}`).join('\n') : 'No projects can be seen from here.';
	const p = wanted?.trim() ? pick(live, wanted, 'project') : live[0];
	if (typeof p === 'string') return p;
	const entries = activity(d, p, now);
	const total = new Map<string, number>();
	for (const entry of entries) total.set(entry.authorId, (total.get(entry.authorId) ?? 0) + entry.hours);
	const byTerm = new Map<string, Map<string, number>>();
	for (const entry of entries) if (entry.hours) { const term = byTerm.get(semesterName(entry.date)) ?? new Map<string, number>(); byTerm.set(semesterName(entry.date), term.set(entry.authorId, (term.get(entry.authorId) ?? 0) + entry.hours)); }
	const each = (some: Map<string, number>) => [...some].filter(([, n]) => n).sort((a, b) => b[1] - a[1]).map(([id, n]) => `${name(id)} ${n}`).join(', ');
	const lines = [
		`${p.name}: ${p.summary}`, `Page: ${url(p)}`,
		`Leads: ${p.leadIds.map(name).join(', ') || 'none'}. Contributors: ${p.contributorIds.map(name).join(', ') || 'none'}.${(p.parts ?? []).map(part => ` ${part.name}: ${part.personIds.map(name).join(', ') || 'nobody'}.`).join('')}${p.inactiveIds.length ? ` Marked inactive: ${p.inactiveIds.map(name).join(', ')}.` : ''}`,
		...channelsOf(p).map(channel => { const part = p.parts?.find(one => one.slack === channel); return `Slack${part ? `, for ${part.name.toLowerCase()}` : ''}: #${channel.name}${channel.id ? ` ${slackUrl(channel.id)}` : ''}`; }),
		...(p.tool === 'aisf' ? ['Every AISF session run is counted on its own, three hours each. Nobody logs those.'] : []),
		...(p.facts?.drive ? [`Drive folder: ${p.facts.drive}`] : []),
		...(p.facts?.doc ? [`Briefs and Updates, the Google Doc: ${p.facts.doc}`] : []),
		...(p.facts?.plan ? [`Planning Doc: ${p.facts.plan}`] : []),
		...(p.parts ?? []).flatMap(part => (part.drive ? [`Drive folder for ${part.name.toLowerCase()}: ${part.drive}`] : [])),
		...(p.links.length ? [`Links: ${p.links.map(link => `${link.label} ${link.url}`).join('; ')}`] : []),
		...(scope.kind !== 'project' && leadsProject(p, person) && p.requestIds.length ? [`Asked to join: ${p.requestIds.map(name).join(', ')}`] : []),
		`Hours logged since the project started: ${each(total) || 'none'}.`,
		...(byTerm.size > 1 ? [`Hours by term: ${[...byTerm].map(([term, some]) => `${term}: ${each(some)}`).join('; ')}.`] : []),
		...(hasPulse(p) ? [`Biweekly Brief, the summary due on the 7th and 21st: ${pulseNow(p, now).late ? `the one due ${pulseNow(p, now).due} is late` : `the next is due ${pulseNow(p, now).due}${pulseNow(p, now).written ? ', already written' : ''}`}.`] : []),
		...pulses(p).slice(0, 6).map(one => `- ${one.term ? pulseName(one) : `Brief due ${pulseName(one)}`}${one.by ? `, ${name(one.by)}` : ''}: ${cut(one.text, 600)}`),
		...(p.updates?.length ? ['Updates, newest first:', ...p.updates.slice(0, 10).map(one => `- ${dayKey(one.at)}, ${name(one.by)}${one.part ? `, ${areaOf(p, one.part)?.name.toLowerCase() ?? ''}` : ''}: ${cut(one.text, 400)}`)] : []),
		...remarks(d, d.feedback.filter(f => f.projectId === p.id), 'Feedback'),
		'Latest activity:', ...entries.slice(0, 15).map(entry => `- [entry ${entry.id}] ${entry.date}, ${name(entry.authorId)}${entry.hours ? `, ${entry.hours} h` : ''}: ${cut(entry.text, 200)}`)
	];
	for (const page of p.pages.slice(0, 8)) lines.push(page.kind === 'notes' ? `Page "${page.title}": ${cut(page.body ?? '', 2500)}` : [
		`Page "${page.title}" (${page.kind}, ${page.rows.length} rows)${page.rows.length > 25 ? ', the newest 25 listed' : ''}`,
		...page.rows.slice(-25).map(row => `- ${cut(page.columns.map(column => `${column.name}: ${row.cells[column.id] ?? ''}`).join('; '), 400)}`)
	].join('\n'));
	return lines.join('\n');
}

/** People by name, role or title, and in full when a name fits only a few. */
function people(ask: Ask): string {
	const { d, person, origin, name: wanted = '' } = ask;
	if (notOpen(person, '/portal/people/')) return 'The directory is not open to them yet.';
	if (!d.people.length) return 'The directory is not looked up in this channel. Ask in a direct message.';
	const roster = d.people.filter(p => !isExample(p.id) && !p.unlisted && !p.name.includes('@'));
	const query = wanted.trim().toLowerCase();
	const label = (p: Person) => roleLabel(p.role, standing(p));
	if (!query) return `${roster.length} people: ${count(roster.map(label))}. ${origin}/portal/people/`;
	const found = roster.filter(p => p.name.toLowerCase().includes(query) || ROLES[p.role].label.toLowerCase() === query || p.titles?.some(title => title.toLowerCase().includes(query)));
	if (query && found.length && found.length <= 3) return `${found.map(p => profile(ask, p)).join('\n\n')}\n${origin}/portal/people/`;
	return found.length ? [
		`${found.length} found${found.length > 40 ? ', the first 40 listed' : ''}.`,
		...found.slice(0, 40).map(p => [`${p.name}: ${label(p)}`, p.titles?.join(', '), p.year, p.course && `course ${p.course}`, p.contactEmail || p.email].filter(Boolean).join(', '))
	].join('\n') : 'Nobody by that name, role or title can be seen from here.';
}

const eventLine = (d: Database, e: PortalEvent) => {
	const going = d.rsvps[e.id]?.length ?? 0;
	return `- [event ${e.id}] ${e.title}, ${when(e.start, e.end)} Eastern${e.location ? `, ${e.location}` : ''}${e.url ? `, RSVP at ${e.url}` : going ? `, ${going} said they are going` : ''}${e.description ? `. ${cut(e.description.replace(/<[^>]+>/g, ' '), 200)}` : ''}`;
};
/** Events ahead or past: 60 days of them, or every one between two dates or matching some words. */
function events(d: Database, person: Person, origin: string, past: boolean, asked: LookUp, now = new Date()): string {
	const [at, span] = [now.getTime(), 60 * 864e5];
	const words = asked.name?.trim().toLowerCase();
	const side = d.events.filter(e => { const t = Date.parse(e.start); return past ? t < at : t >= at - 3 * 36e5; });
	const list = side.filter(e => { const t = Date.parse(e.start), on = dayKey(e.start); return words || asked.from || asked.to
		? (!words || e.title.toLowerCase().includes(words)) && (!asked.from || on >= asked.from) && (!asked.to || on <= asked.to)
		: Math.abs(t - at) < span; })
		.sort((a, b) => (past ? b.start.localeCompare(a.start) : a.start.localeCompare(b.start)));
	const came = (e: PortalEvent) => (past && can(person.role, 'register') && d.checkins[e.id]?.length ? `. ${d.checkins[e.id].length} checked in` : '');
	const only = words && list.length <= 2 ? list.map(e => eventPeople(d, person, e.id, now)).filter(Boolean) : [];
	const said = words && list.length <= 5 ? list.flatMap(e => remarks(d, d.feedback.filter(f => f.eventId === e.id), `Comments on ${e.title}`)) : [];
	const oldest = past ? side.map(e => e.start).sort()[0] : undefined;
	return [
		...(list.length > 30 ? [`${list.length} in all, 30 listed.`] : []),
		list.slice(0, 30).map(e => eventLine(d, e) + came(e)).join('\n') || 'None.', ...only, ...said,
		...(oldest ? [`Events on record go back to ${longDay(oldest)}.`] : []), ...(eventsOpen(person) ? [`All events: ${origin}/portal/events/`] : [])
	].join('\n');
}

/** AI Safety Fundamentals this term: cohorts, who came each week, and for its directors the applications. */
function aisf(d: Database, person: Person, origin: string): string {
	if (!d.cohorts.length) return 'AISF is not looked up in this channel. The public page is https://mitaialignment.org/aisf/ . Anything more can be asked in a direct message.';
	const name = names(d);
	const organizer = can(person.role, 'register');
	const weeks = WEEKS.filter(week => week <= currentWeek());
	const lines = d.cohorts.filter(c => !isExample(c.id)).map(c => {
		const fellows = d.people.filter(p => p.cohortId === c.id).length;
		return `${c.id}: ${WEEKDAYS[c.day]}s ${clock(c.time)}, ${c.room}, ${c.facilitatorIds.map(name).join(' and ')}${organizer ? `, ${fellows} fellows, came by week: ${weeks.map(week => attended(d, c.id, week).size || 'nobody marked').join(', ')}` : ''}`;
	});
	const asked = d.applications.filter(a => !isExample(a.id));
	if (directsAisf(d, person) && asked.length) lines.push(`AISF applications: ${asked.length} (${count(asked.map(a => a.decision ?? 'no decision'))}), received ${shortDay(asked.map(a => a.submittedAt).sort()[0])} to ${shortDay(asked.map(a => a.submittedAt).sort().at(-1)!)}. By track: ${count(asked.map(a => a.track))}. ${origin}/portal/membership/?tab=aisf`);
	// Earlier terms, from each person's history. How they attended is sent to organizers only.
	const before = d.people.flatMap(p => (p.history ?? []).filter(item => item.when && /AISF|fellowship/i.test(item.what)));
	const terms = [...new Set(before.map(item => item.when!))].sort((a, b) => rank(b) - rank(a));
	if (terms.length) lines.push('Earlier terms, counting only people who have a portal account:', ...terms.map(term => {
		const then = before.filter(item => item.when === term);
		const statuses = organizer ? count(then.flatMap(item => (item.status ? [item.status] : []))) : '';
		return `- ${term}: ${count(then.map(item => item.what))}${statuses ? `. Marked: ${statuses}` : ''}`;
	}));
	return `${lines.join('\n')}\nPage: ${origin}/portal/aisf/`;
}

/** Everything there is to look up. Which page each covers is in LOOK_UPS of server/portal/ask.ts; a new page of the portal gets a line in both. */
export const THINGS = ['membership_applications', 'projects', 'people', 'events', 'past_events', 'aisf', 'aisf_ratings', 'aisf_fellows', 'aisf_applications', 'member_meetings', 'hours', 'recent_activity', 'forum', 'meetups', 'admin', 'over_time'] as const;
export type LookUp = { what: (typeof THINGS)[number]; name?: string; week?: number } & Partial<Asked>;
/** The most a look-up says at once. */
const MOST = 24_000;
/** Answers one look-up, from a view already narrowed to where the question was asked. */
export function lookUp(d: Database, person: Person, scope: Scope, asked: LookUp, origin: string, now = new Date(), extra?: Extra): string {
	const on = (value?: string) => (/^\d{4}-\d{2}-\d{2}$/.test(value ?? '') ? value : undefined);
	return cut(found(d, person, scope, asked, origin, now, { d, person, scope, origin, now, name: asked.name, week: asked.week, from: on(asked.from), to: on(asked.to), extra }), MOST);
}
function found(d: Database, person: Person, scope: Scope, asked: LookUp, origin: string, now: Date, ask: Ask): string {
	switch (asked.what) {
		case 'membership_applications': return membership(d, person, scope, origin, asked.name, now);
		case 'projects': return projects(d, person, scope, origin, asked.name, now);
		case 'people': return people(ask);
		case 'events': return events(d, person, origin, false, asked, now);
		case 'past_events': return events(d, person, origin, true, asked, now);
		case 'aisf': return aisf(d, person, origin);
		case 'aisf_ratings': return aisfRatings(ask);
		case 'aisf_fellows': return aisfFellows(ask);
		case 'aisf_applications': return aisfApplications(ask);
		case 'member_meetings': return memberMeetings(ask);
		case 'hours': return hours(ask);
		case 'recent_activity': return recentActivity(ask);
		case 'forum': return forum(ask);
		case 'meetups': return meetups(ask);
		case 'admin': return admin(ask);
		case 'over_time': return overTime(d, person, scope, { ...asked, measures: asked.measures ?? [] }, now);
		default: return 'There is nothing to look up by that name.';
	}
}

// --- Changing things ---------------------------------------------------------------

export const CHANGES = ['log_hours', 'change_log_entry', 'delete_log_entry', 'join_project', 'set_active_on_project', 'set_project_role', 'answer_join_request', 'rsvp', 'mark_attendance'] as const;
/** The portal actions those come down to: the only ones a button from an answer may carry. */
export const ASKED_DEEDS = ['logUpdate', 'editLogEntry', 'removeLogEntry', 'askToJoin', 'setProjectActive', 'setProjectRole', 'reviewJoin', 'toggleRsvp', 'setRegister'] as const;
export type AskedDeed = { name: (typeof ASKED_DEEDS)[number]; args: unknown[]; summary: string; done: string; then?: Deed['then'] };
export type Change = {
	change: (typeof CHANGES)[number]; project?: string; person?: string; entry_id?: string; event_id?: string;
	hours?: number; date?: string; text?: string; active?: boolean; accept?: boolean; going?: boolean;
	role?: 'lead' | 'contributor' | 'remove'; week?: number; status?: 'present' | 'absent' | 'makeup' | 'excused' | 'clear';
};

const same = (a: Database, b: Database) => (Object.keys(b) as (keyof Database)[]).every(key => a[key] === b[key] || JSON.stringify(a[key]) === JSON.stringify(b[key]));

/** A change someone asked for, as the button that would make it, or why it can't be. Projects, events and
 * entries are looked up in `d`, the narrowed view, and people in `full`, the asker's whole view, so that a lead can
 * add someone from the project's channel. The change is tried on `all`, their side of the database, with the portal's own rules. */
export function propose(all: Database, full: Database, d: Database, person: Person, scope: Scope, asked: Change, now = new Date()): AskedDeed | string {
	if (scope.kind === 'public') return 'Changes are not made from this channel. Ask in a direct message, or in the project\'s own channel.';
	if (scope.kind === 'project' && ['rsvp', 'mark_attendance'].includes(asked.change)) return 'Only changes to this project are made from this channel. Ask in a direct message.';
	const deed = work(full, d, person, asked, now);
	if (typeof deed === 'string') return deed;
	if (deed.args.some(arg => JSON.stringify(arg ?? null).length > 1200)) return 'That text is too long for Slack. Shorten it, or log it in the portal.';
	const action = ACTIONS[deed.name] as (ctx: Ctx, ...args: unknown[]) => Database | string | void;
	let made = 0;
	const out = action({ d: all, me: person, uid: () => `try${made++}`, now: () => now.toISOString() }, ...deed.args);
	if (typeof out === 'string') return out;
	if (!out || same(all, out)) return 'The portal would not make that change: the asker is not allowed to, or it is already so.';
	return deed;
}

function work(full: Database, d: Database, person: Person, asked: Change, now: Date): AskedDeed | string {
	const live = d.projects.filter(p => p.status === 'active');
	const project = () => (!asked.project?.trim() && live.length === 1 ? live[0] : pick(live, asked.project, 'project'));
	const someone = () => pick(full.people.filter(p => isExample(p.id) === isExample(person.id)), asked.person, 'person');
	const today = dayKey(now);
	const entry = (hours: number | undefined, date: string, text: string | undefined) => {
		if (typeof hours !== 'number' || !(hours >= 0) || hours > 100) return 'Ask how many hours it took.';
		if (!text?.trim()) return 'Ask what they did, in a few words.';
		if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today) return 'The date has to be today or earlier.';
		return { date, hours: Math.round(hours * 4) / 4, text: cut(text.trim(), 500) };
	};
	const span = (hours: number) => `${hours} ${hours === 1 ? 'hour' : 'hours'}`;
	const page = (p: Project): Deed['then'] => ({ action: 'Open project', href: `/portal/projects/${p.id}/` });

	if (asked.change === 'rsvp') {
		const event = d.events.find(e => e.id === asked.event_id);
		if (!event) return 'Look up events first and pass the event id.';
		if (event.url) return `RSVPs for this one are at ${event.url}, not in the portal.`;
		const going = !!d.rsvps[event.id]?.includes(person.id);
		if (going === (asked.going !== false)) return going ? 'They are already down as going.' : 'They are not down as going.';
		return { name: 'toggleRsvp', args: [event.id], summary: going ? `Take back your RSVP to ${event.title}, ${day(event.start)}` : `RSVP to ${event.title}, ${day(event.start)}`, done: going ? 'RSVP taken back.' : 'You are down as going.' };
	}
	if (asked.change === 'mark_attendance') {
		const who = pick(d.people.filter(p => p.cohortId && !isExample(p.id)), asked.person, 'fellow');
		if (typeof who === 'string') return who;
		if (!WEEKS.includes(asked.week ?? 0)) return 'Ask which week of AISF it was.';
		const status = asked.status === 'clear' ? null : asked.status;
		if (status === undefined) return 'Ask whether they were present, excused or at a make-up.';
		return { name: 'setRegister', args: [who.id, asked.week, status], summary: status ? `Mark ${who.name} as ${status === 'makeup' ? 'a make-up' : status} for AISF week ${asked.week}` : `Clear ${who.name}'s mark for AISF week ${asked.week}`, done: 'Attendance saved.' };
	}

	const p = project();
	if (typeof p === 'string') return p;
	switch (asked.change) {
		case 'log_hours': {
			if (!onProject(p, person.id) && !leadsProject(p, person)) return `They are not on ${p.name}, so they can't log hours there. They can ask to join it.`;
			if (automatic(p)) return 'AISF facilitation hours are counted by the portal: three hours to whoever ran each session, a cover included. Preparing and debriefing are not logged on top. Say so in a sentence. If they say they covered a session, look up aisf_fellows to see whether the cover is marked, and if it is not, link Attendance to mark it.';
			const kept = entry(asked.hours, asked.date ?? today, asked.text);
			if (typeof kept === 'string') return kept;
			return { name: 'logUpdate', args: [p.id, kept], summary: `Log ${span(kept.hours)} on ${p.name} for ${day(kept.date)}: ${kept.text}`, done: `Logged ${span(kept.hours)} on ${p.name}.`, then: page(p) };
		}
		case 'change_log_entry':
		case 'delete_log_entry': {
			const found = activity(d, p, now).find(item => item.id === asked.entry_id);
			if (!found) return 'Look up the project first and pass the id of the entry.';
			const whose = found.authorId === person.id ? 'your' : `${names(d)(found.authorId)}'s`;
			if (asked.change === 'delete_log_entry') return { name: 'removeLogEntry', args: [p.id, found.id], summary: `Delete ${whose} entry on ${p.name} from ${day(found.date)}, ${span(found.hours)}: ${cut(found.text, 200)}`, done: 'Entry deleted.', then: page(p) };
			const kept = entry(asked.hours ?? found.hours, asked.date ?? found.date, asked.text ?? found.text);
			if (typeof kept === 'string') return kept;
			return { name: 'editLogEntry', args: [p.id, found.id, kept], summary: `Change ${whose} entry on ${p.name} from ${day(found.date)} to ${span(kept.hours)}, ${day(kept.date)}: ${kept.text}`, done: 'Entry changed.', then: page(p) };
		}
		case 'join_project': {
			if (onProject(p, person.id)) return 'They are already on it.';
			// Asking twice would take the request back.
			if (full.projects.find(one => one.id === p.id)?.requestIds.includes(person.id)) return 'They have already asked to join, and a lead has not answered yet.';
			return { name: 'askToJoin', args: [p.id], summary: `Ask to join ${p.name}`, done: `Asked to join ${p.name}. A lead will answer.`, then: page(p) };
		}
		case 'set_active_on_project': {
			const active = asked.active !== false;
			return { name: 'setProjectActive', args: [p.id, active], summary: active ? `Mark yourself active on ${p.name}` : `Mark yourself inactive on ${p.name}`, done: active ? `You are active on ${p.name}.` : `You are inactive on ${p.name}, and won't be reminded about it.`, then: page(p) };
		}
		case 'set_project_role': {
			const who = someone();
			if (typeof who === 'string') return who;
			if (!asked.role) return 'Ask whether they should be a lead, a contributor or taken off.';
			return { name: 'setProjectRole', args: [p.id, who.id, asked.role === 'remove' ? null : asked.role], summary: asked.role === 'remove' ? `Take ${who.name} off ${p.name}` : `Make ${who.name} a ${asked.role} on ${p.name}`, done: asked.role === 'remove' ? `${who.name} is off ${p.name}.` : `${who.name} is a ${asked.role} on ${p.name}.`, then: page(p) };
		}
		case 'answer_join_request': {
			const who = someone();
			if (typeof who === 'string') return who;
			if (typeof asked.accept !== 'boolean') return 'Ask whether to accept or turn down the request.';
			return { name: 'reviewJoin', args: [p.id, who.id, asked.accept], summary: `${asked.accept ? 'Accept' : 'Turn down'} ${who.name}'s request to join ${p.name}`, done: asked.accept ? `${who.name} is on ${p.name}.` : 'Request turned down.', then: page(p) };
		}
		default: return 'Atlas can\'t make that change.';
	}
}
