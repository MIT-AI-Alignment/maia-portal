// Real people and example accounts use the same database but never see each other's records.
// A real account is sent no example record. An example account, which anyone with the shared
// example password can open, is sent only example records and public events: no real person,
// application, form or logbook entry. Changes are split the same way, so an example account can
// only ever write example records.
import { isExample } from '../../portal/model.ts';
import { ROUNDS } from '../../portal/rounds.ts';
import type { Database, Person, Project } from '../../portal/model.ts';

type Row = Record<string, unknown>;
const ex = (...ids: unknown[]) => ids.some(id => typeof id === 'string' && isExample(id));

/** Whether a row belongs to the examples, for every collection held as a list. */
const OWNED: { [K in keyof Database]: Database[K] extends unknown[] ? (row: Database[K][number]) => boolean : null } = {
	people: p => ex(p.id),
	events: e => ex(e.createdBy),
	posts: p => ex(p.authorId),
	annotations: a => ex(a.authorId),
	comments: c => ex(c.authorId),
	questions: q => ex(q.authorId),
	forecasts: f => ex(f.personId),
	polls: p => ex(p.authorId),
	thanks: t => ex(t.fromId, t.toId),
	cohorts: c => ex(c.id),
	applications: a => ex(a.id, a.cohortId),
	forms: f => ex(f.personId, f.cohortId),
	register: r => ex(r.personId),
	standouts: s => ex(s.personId),
	reflections: r => ex(r.cohortId, r.by),
	rankings: r => ex(r.by),
	switches: s => ex(s.personId, s.from, s.to),
	membership: m => ex(m.id, m.personId),
	meetings: m => ex(m.a, m.b),
	feedback: f => f.example === true,
	// Switches for the whole portal: the examples have them as they stand and cannot change one.
	features: () => false,
	// Projects and rounds are shared rows, split field by field below.
	projects: () => false,
	rounds: () => false,
	rsvps: null,
	checkins: null,
	hearts: null
};

const ID_LISTS = ['leadIds', 'contributorIds', 'requestIds', 'inactiveIds'] as const;
/** A log entry belongs to the examples when an example person wrote it. Made-up entries under a real
 * person's name (id "example-…") belong to neither side: they are kept, and shown to nobody. */
const onSide = (entry: Project['log'][number], examples: boolean) =>
	examples ? ex(entry.authorId) : !ex(entry.authorId, entry.id);
const onlyIds = (project: Project, examples: boolean): Project => ({
	...project,
	...Object.fromEntries(ID_LISTS.map(key => [key, (project[key] ?? []).filter(id => isExample(id) === examples)])),
	contactId: project.contactId && isExample(project.contactId) === examples ? project.contactId : undefined,
	...(project.parts ? { parts: project.parts.map(part => ({ ...part, personIds: part.personIds.filter(id => isExample(id) === examples) })) } : {}),
	log: project.log.filter(entry => onSide(entry, examples)),
	...(project.pulse ? { pulse: project.pulse.filter(item => isExample(item.by) === examples) } : {}),
	...(project.updates ? { updates: project.updates.filter(item => isExample(item.by) === examples) } : {})
});
const splitMap = (map: Record<string, string[]>, examples: boolean) =>
	Object.fromEntries(Object.entries(map).map(([key, people]) => [key, people.filter(id => isExample(id) === examples)]));

/** What one side may see: the real records, or the examples. */
export function world(d: Database, examples: boolean): Database {
	const out = { ...d } as Record<string, unknown>;
	for (const [name, owned] of Object.entries(OWNED)) {
		if (owned) out[name] = (d[name as keyof Database] as Row[]).filter(row => (owned as (r: Row) => boolean)(row) === examples);
	}
	const view = out as Database;
	// A forecasting round's questions are nobody's, so the examples have them too, to answer among themselves.
	if (examples) view.questions = d.questions.filter(q => ex(q.authorId) || (q.round && !q.authorId));
	view.features = d.features;
	view.rsvps = splitMap(d.rsvps, examples);
	view.checkins = splitMap(d.checkins, examples);
	view.hearts = d.hearts && splitMap(d.hearts, examples);
	if (!examples) {
		view.projects = d.projects.map(project => onlyIds(project, false));
		return view;
	}
	// Examples: a project only where an example person is on it, with nothing of its own. Their events are their
	// own; the public calendar reaches them separately (calendars.ts).
	view.projects = d.projects
		.filter(project => ID_LISTS.some(key => (project[key] ?? []).some(isExample)))
		.map(project => ({ ...onlyIds(project, true), links: [], pages: [], facts: undefined, ...(project.parts ? { parts: onlyIds(project, true).parts!.map(({ slack: _slack, drive: _drive, ...part }) => part) } : {}) }));
	view.rounds = [];
	return view;
}

/** The real member meetings, for an exec looking through an example account: what is on, with nobody's name. */
export const realMeetings = (d: Database) =>
	d.events.filter(event => event.kind === 'meeting' && !ex(event.createdBy)).map(event => ({ ...event, createdBy: undefined, signups: event.signups && [] }));

/** Whoever curated a forecast set, for an exec looking through an example account, so their name there opens their profile as it does
 * for a real member. `unlisted` keeps them off that account's Community page. */
export const curators = (d: Database): Person[] => {
	const ids = new Set(ROUNDS.flatMap(round => round.by?.id ?? []));
	return d.people.filter(p => ids.has(p.id)).map(p => ({ ...p, unlisted: true }));
};

/** The whole database after one side's change: that side's records from `after`, the other side's from `before`. */
export function merge(before: Database, after: Database, examples: boolean): Database {
	const out = { ...before } as Record<string, unknown>;
	for (const [name, owned] of Object.entries(OWNED)) {
		if (!owned || name === 'projects' || name === 'rounds' || name === 'events') continue;
		const key = name as keyof Database;
		const test = owned as (r: Row) => boolean;
		out[name] = [...(before[key] as Row[]).filter(row => test(row) !== examples), ...(after[key] as Row[]).filter(row => test(row) === examples)];
	}
	const both = (map: 'rsvps' | 'checkins' | 'hearts') => {
		const keys = new Set([...Object.keys(before[map] ?? {}), ...Object.keys(after[map] ?? {})]);
		return Object.fromEntries([...keys].map(key => [key, [
			...(before[map]?.[key] ?? []).filter(id => isExample(id) !== examples),
			...(after[map]?.[key] ?? []).filter(id => isExample(id) === examples)
		]]));
	};
	const d = out as Database;
	d.rsvps = both('rsvps');
	d.checkins = both('checkins');
	d.hearts = before.hearts && both('hearts');
	// Events: a real account changes every event except the examples' own; an example account only its own.
	d.events = [...before.events.filter(e => ex(e.createdBy) !== examples), ...after.events.filter(e => ex(e.createdBy) === examples)];
	// Projects: a real account owns the project itself, and the example people on it and their entries are kept
	// as they were. An example account changes only its own people and entries, on projects that already exist.
	d.projects = examples
		? before.projects.map(project => {
			const changed = after.projects.find(p => p.id === project.id);
			return changed ? withSide(project, changed, true) : project;
		})
		: after.projects.map(project => {
			const earlier = before.projects.find(p => p.id === project.id);
			if (!earlier) return project;
			// Unchanged by this account: keep the stored row exactly as it was.
			if (JSON.stringify(project) === JSON.stringify(onlyIds(earlier, false))) return earlier;
			// The project as this account left it, with the people and entries it was never sent put back.
			const { leadIds, contributorIds, requestIds, inactiveIds, contactId, log, pulse, updates, parts } = withSide(earlier, project, false);
			return { ...project, leadIds, contributorIds, requestIds, inactiveIds, contactId, log, ...(pulse ? { pulse } : {}), ...(updates ? { updates } : {}), ...(parts ? { parts } : {}) };
		});
	if (!examples) d.rounds = after.rounds;
	return d;
}

/** `base` with one side's people and log entries taken from `from` instead. */
function withSide(base: Project, from: Project, examples: boolean): Project {
	const kept = { ...onlyIds(base, !examples), log: base.log.filter(entry => !onSide(entry, examples)) };
	const side = onlyIds(from, examples);
	if (JSON.stringify(onlyIds(base, examples)) === JSON.stringify(side)) return base;
	return {
		...base,
		...Object.fromEntries(ID_LISTS.map(key => [key, [...(kept[key] ?? []), ...(side[key] ?? [])]])),
		contactId: base.contactId && isExample(base.contactId) !== examples ? base.contactId : side.contactId ?? kept.contactId,
		// The roles themselves belong to the real side; each side has its own people in them.
		...(base.parts || from.parts ? { parts: ((examples ? base.parts : from.parts) ?? []).map(part => {
			const of = (project: Project) => project.parts?.find(one => one.id === part.id)?.personIds ?? [];
			return { ...part, personIds: [...of(base).filter(id => isExample(id) !== examples), ...of(from).filter(id => isExample(id) === examples)] };
		}) } : {}),
		// Newest first, as the log is kept.
		log: [...kept.log, ...side.log].sort((a, b) => b.at.localeCompare(a.at)),
		...(kept.pulse || side.pulse ? { pulse: [...(kept.pulse ?? []), ...(side.pulse ?? [])].sort((a, b) => b.due.localeCompare(a.due)) } : {}),
		...(kept.updates || side.updates ? { updates: [...(kept.updates ?? []), ...(side.updates ?? [])].sort((a, b) => b.at.localeCompare(a.at)) } : {})
	};
}
