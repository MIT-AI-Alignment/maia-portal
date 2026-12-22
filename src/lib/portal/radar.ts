// #exec-atlas: exec tell Atlas about people they have met. This is the part that needs no server: which records a
// name could mean, and how a person's past with MAIA is shown in Slack. The rest is in server/portal/radar.ts.
import { majorLabel } from './courses.ts';
import { termLabel } from './involvement.ts';

/** Exec's channel for Atlas in Slack, where every message reaches it. Known by its id, so renaming another channel can't open it. */
export const RADAR = 'C0CUHSP3Y13';

/** A MAIA People record, as much of it as is shown. */
export type RadarPerson = {
	record: string; maiaId: string; name: string; emails: string[]; kerberos?: string;
	classYear?: number; gradYear?: number; degree?: string; major?: string; standing?: string;
};
/** A row of Prospects that exec wrote from #exec-atlas. */
export type RadarNote = { id: string; name: string; note: string; by: string; date: string; person?: string };
export type Past = { kind: string; program?: string; term?: string; date?: string };

const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const words = (text: string) => plain(text).split(' ').filter(Boolean);

/** The people a name could mean, for whoever wrote it to choose from: never a match by itself. First and last name
 * both found come first; without one, the same last name and first initial (Mike for Michael). One word finds first or last names. */
export function possible<T extends { name: string }>(people: T[], name: string): T[] {
	const asked = words(name);
	if (!asked.length) return [];
	const list = people.map(person => ({ person, has: words(person.name) })).filter(one => one.has.length);
	if (asked.length === 1) return list.filter(one => one.has[0] === asked[0] || one.has.at(-1) === asked[0]).map(one => one.person);
	const [first, last] = [asked[0], asked.at(-1)!];
	const both = list.filter(one => one.has.includes(first) && one.has.includes(last));
	return (both.length ? both : list.filter(one => one.has.at(-1) === last && one.has[0][0] === first[0])).map(one => one.person);
}

/** Someone in a few words, enough to tell two people of one name apart: "Class of 2029, 6-3". */
export const about = (p: RadarPerson) => [
	p.classYear ? `Class of ${p.classYear}` : [p.degree && !/^(none|bachelors)$/i.test(p.degree) ? p.degree : '', p.gradYear].filter(Boolean).join(' '),
	p.major && majorLabel(p.major), p.standing
].filter(Boolean).join(', ');

const KINDS: Record<string, string> = { Applied: 'applied', Accepted: 'accepted', 'Not accepted': 'not accepted', Waitlisted: 'waitlisted', Withdrew: 'withdrew', Attended: 'attended', Facilitated: 'facilitated', Organized: 'organized', RSVP: 'signed up', 'Interest form': 'interest form' };
const ROLE_ORDER = ['Exec', 'Organizer', 'Member', 'Fellow'];
const SEASON = ['IAP', 'SP', 'SU', 'FA'];
const order = (term = '') => { const [, season, year] = term.match(/^([A-Z]+)(\d\d)$/) ?? []; return season ? Number(year) * 10 + SEASON.indexOf(season) : -1; };

/** Someone's past with MAIA, newest term first, one line for each program in a term: "AISF FA'25: applied, accepted, attended 6". */
export function pastLines(rows: Past[], roles: { role: string; term: string }[], most = 6): string[] {
	const groups = new Map<string, { program: string; term: string; kinds: Map<string, number> }>();
	for (const row of rows) {
		const kind = KINDS[row.kind];
		// Organizing is said by their roles.
		if (!kind || row.program === 'Organizing') continue;
		const [program, term] = [row.program || 'MAIA', row.term ?? ''];
		const group = groups.get(`${program}|${term}`) ?? { program, term, kinds: new Map() };
		group.kinds.set(kind, (group.kinds.get(kind) ?? 0) + 1);
		groups.set(`${program}|${term}`, group);
	}
	const asked = Object.values(KINDS);
	const lines = [...groups.values()].sort((a, b) => order(b.term) - order(a.term)).map(({ program, term, kinds }) =>
		`${[program, termLabel(term)].filter(Boolean).join(' ')}: ${[...kinds].sort((a, b) => asked.indexOf(a[0]) - asked.indexOf(b[0])).map(([kind, n]) => (n > 1 && kind === 'attended' ? `${kind} ${n}` : kind)).join(', ')}`);
	const held = new Map<string, string[]>();
	for (const { role, term } of [...roles].sort((a, b) => order(b.term) - order(a.term))) if (!held.get(role)?.includes(term)) held.set(role, [...(held.get(role) ?? []), term]);
	const rank = (role: string) => { const at = ROLE_ORDER.indexOf(role); return at < 0 ? ROLE_ORDER.length : at; };
	const all = [...[...held].sort((a, b) => rank(a[0]) - rank(b[0])).map(([role, terms]) => `${role}, ${terms.map(termLabel).join(', ')}`), ...lines];
	return all.length > most ? [...all.slice(0, most), `${all.length - most} more`] : all;
}

export const escaped = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);
const said = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });

type Block = Record<string, unknown>;
const section = (text: string): Block => ({ type: 'section', text: { type: 'mrkdwn', text: cut(text, 2900) } });
export const button = (label: string, id: string, extra: object): object => ({ type: 'button', text: { type: 'plain_text', text: cut(label, 75) }, action_id: id, ...extra });

/** A person as Slack shows them: who they are, what they have done with MAIA, what exec said before, and the pages to open. */
export function card(p: RadarPerson, past: string[], notes: RadarNote[], links: { label: string; url: string }[]): Block[] {
	const who = about(p);
	const lines = [`*${escaped(p.name)}*${who ? `, ${escaped(who)}` : ''}`, ...(past.length ? past.map(line => `• ${escaped(line)}`) : ['Nothing on file with MAIA yet.'])];
	const earlier = notes.slice(0, 5).map(n => `• ${escaped(n.by)}, ${said(n.date)}: ${escaped(cut(n.note, 300))}`);
	return [
		section(lines.join('\n')),
		...(earlier.length ? [section(`*Earlier notes*\n${earlier.join('\n')}${notes.length > 5 ? `\n${notes.length - 5} more` : ''}`)] : []),
		...(links.length ? [{ type: 'actions', elements: links.map((link, i) => button(link.label, `link:${p.maiaId}:${i}`, { url: link.url })) }] : [])
	];
}

/** A person in a few lines with a button to their profile, for a reply in the channel: the newest of their past and of what exec said. */
export function short(p: RadarPerson, past: string[], notes: RadarNote[], links: { label: string; url: string }[]): Block {
	const who = [`*${escaped(p.name)}*`, escaped(about(p))].filter(Boolean).join(', ');
	const earlier = notes.slice(0, 2).map(n => `${escaped(n.by)}, ${said(n.date)}: ${escaped(cut(n.note, 200))}`);
	return {
		...section([who, past.length ? past.slice(0, 2).map(escaped).join('. ') : 'Nothing on file with MAIA yet', ...earlier, ...(notes.length > 2 ? [`${notes.length - 2} more earlier ${notes.length === 3 ? 'note' : 'notes'}`] : [])].join('\n')),
		...(links[0] ? { accessory: button(links[0].label, `link:${p.maiaId}:short`, { url: links[0].url }) } : {})
	};
}

/** Asks whoever wrote a note, already saved as row `noteId` of Prospects, which person they mean. Each answer is a button; `u` is the only account that may press it. */
export const choose = (noteId: string, name: string, people: RadarPerson[], asker: string): Block[] => [
	section([`Which *${escaped(name)}* is this?`, ...people.map(p => `• ${escaped([p.name, about(p), p.emails[0]].filter(Boolean).join(', '))}`)].join('\n')),
	{ type: 'actions', block_id: `radar:${noteId}`, elements: [
		...people.map((p, i) => button(people.filter(one => one.name === p.name).length > 1 ? `${p.name}, ${about(p) || p.maiaId}` : p.name, `radar:is:${i}`, { value: JSON.stringify({ note: noteId, record: p.record, u: asker }) })),
		button('Someone New', 'radar:new', { value: JSON.stringify({ note: noteId, u: asker }) }),
		button('Drop Note', 'radar:drop', { value: JSON.stringify({ note: noteId, u: asker }) })
	] }
];
