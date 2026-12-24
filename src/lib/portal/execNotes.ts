// #exec-atlas: exec tell Atlas about people they have met. This is the part that needs no server: which records a
// name could mean, and how a person's past with MAIA is shown in Slack. The rest is in server/portal/execNotes.ts.
import { majorLabel } from './courses.ts';

/** Exec's channel for Atlas in Slack, where every message reaches it. Known by its id, so renaming another channel can't open it. */
export const EXEC_ATLAS = 'C0CUHSP3Y13';

/** A MAIA People record, as much of it as is shown. */
export type OnFile = {
	record: string; maiaId: string; name: string; emails: string[]; kerberos?: string;
	classYear?: number; gradYear?: number; degree?: string; major?: string; standing?: string;
};
/** A note exec wrote about someone, kept in Prospects, written from #exec-atlas. `email` is kept until the note is linked to someone. */
export type ExecNote = { id: string; name: string; note: string; by: string; date: string; person?: string; link?: string; email?: string };
export type Past = { kind: string; program?: string; term?: string; date?: string; detail?: string };
export type Held = { role: string; term: string; program?: string };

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
export const about = (p: OnFile) => [
	p.classYear ? `Class of ${p.classYear}` : [p.degree && !/^(none|bachelors)$/i.test(p.degree) ? p.degree : '', p.gradYear].filter(Boolean).join(' '),
	p.major && majorLabel(p.major), p.standing
].filter(Boolean).join(', ');

const KINDS: Record<string, string> = { Applied: 'applied', Accepted: 'accepted', 'Not accepted': 'not accepted', Waitlisted: 'waitlisted', Withdrew: 'withdrew', Confirmed: 'confirmed', Attended: 'attended', Facilitated: 'facilitated', Organized: 'organized', RSVP: 'signed up', 'Interest form': 'interest form' };
const ROLE_ORDER = ['Exec', 'Organizer', 'Member', 'Fellow'];
const SEASON = ['IAP', 'SP', 'SU', 'FA'];
const order = (term = '') => { const [, season, year] = term.match(/^([A-Z]+)(\d\d)$/) ?? []; return season ? Number(year) * 10 + SEASON.indexOf(season) : -1; };

const STARTS: Record<string, string> = { IAP: '01-01', SP: '02-01', SU: '06-01', FA: '09-01' };
/** When something happened: its date, or else the start of its term. */
const when = ({ date, term = '' }: Past) => { const [, season, year] = term.match(/^([A-Z]+)(\d\d)$/) ?? []; return date || (STARTS[season] ? `20${year}-${STARTS[season]}` : ''); };
const ENDS: Record<string, string> = { IAP: '01-31', SP: '05-31', SU: '08-31', FA: '12-14' };
/** Someone with a role in a term was active until it ended, or until today while it runs. */
const until = ({ date, term = '' }: Past, today: string) => { const [, season, year] = term.match(/^([A-Z]+)(\d\d)$/) ?? []; const end = STARTS[season] ? `20${year}-${ENDS[season]}` : ''; return date || (end > today ? today : end); };
/** The last day someone did anything with MAIA, or '' when nothing says. Being mailed, or anything else that only happened to them, is not counted. */
export const lastActive = (rows: Past[], today = new Date().toISOString().slice(0, 10)) => rows.filter(row => KINDS[row.kind] || row.kind === 'Role').map(row => (row.kind === 'Role' ? until(row, today) : when(row))).sort().at(-1) ?? '';

// What aisf.py in the history sync writes beside how an AISF application ended.
const ENDED = /^(Did not take part|Offered a place in a later term|Referred to the Harvard program|\d+ sessions?, not on a cohort)$/;
// Membership and organizing are said by the roles someone held, not as programs.
const HELD = ['Membership', 'Organizing', 'Member meetings'];
/** What someone was in a term of a program, "fellow, 6 sessions" or "facilitator", when they have a Role row for it. Nothing else on file for the term matters then. */
function partIn(rows: Past[]): string {
	const roles = rows.filter(row => row.kind === 'Role' && !HELD.includes(row.program ?? '')).map(row => row.detail ?? '');
	if (!roles.length) return '';
	if (roles.some(detail => /^(Facilitator|Organizer)/.test(detail))) return 'facilitator';
	const [role] = roles[0].split(',');
	if (role && role !== 'Fellow') return role[0].toLowerCase() + role.slice(1);
	const sessions = Math.max(0, ...roles.map(detail => Number(detail.match(/(\d+) sessions?\b/)?.[1] ?? 0)));
	return sessions && sessions <= 8 ? `fellow, ${sessions} ${sessions === 1 ? 'session' : 'sessions'}` : 'fellow';
}

/** One outcome where the record holds both an acceptance and a rejection for the same program and term, as when someone
 * was put in a planned cohort and then turned down. Taking part settles it, then the newest dated decision. */
function outcome(rows: Past[], tookPart: boolean): string {
	const decided = rows.filter(row => row.kind === 'Accepted' || row.kind === 'Not accepted');
	if (new Set(decided.map(row => row.kind)).size < 2) return '';
	if (tookPart) return 'Accepted';
	const newest = decided.map(row => row.date ?? '').sort().at(-1);
	const last = new Set(decided.filter(row => newest && row.date === newest).map(row => row.kind));
	return last.size === 1 ? [...last][0] : 'unclear';
}

/** Someone's past with MAIA, newest term first and their roles before the rest of a term, one line for each program in
 * a term: "AISF FA25: applied, accepted, attended 6". */
export function pastLines(rows: Past[], roles: Held[], most = 6): string[] {
	const groups = new Map<string, { program: string; term: string; rows: Past[] }>();
	for (const row of rows) {
		// Organizing is said by their roles.
		if ((!KINDS[row.kind] && !(row.kind === 'Role' && row.program && !HELD.includes(row.program))) || row.program === 'Organizing') continue;
		const [program, term] = [row.program || 'MAIA', row.term ?? ''];
		const group = groups.get(`${program}|${term}`) ?? { program, term, rows: [] };
		group.rows.push(row);
		groups.set(`${program}|${term}`, group);
	}
	const lines = [...groups.values()].map(({ program, term, rows: all }) => {
		const at = { at: order(term), rank: ROLE_ORDER.length + 1, day: all.map(when).sort().at(-1) ?? '' };
		const label = [program, term].filter(Boolean).join(' ');
		const part = partIn(all);
		if (part) return { ...at, line: `${label}: ${part}` };
		const tookPart = all.some(row => row.kind === 'Attended' || row.kind === 'Facilitated') || (program === 'AISF' && roles.some(one => one.role === 'Fellow' && one.term === term));
		const settled = outcome(all, tookPart);
		const said = Object.keys(KINDS).flatMap(kind => {
			const n = all.filter(row => row.kind === kind).length;
			if (!n || (settled && settled !== kind && (kind === 'Accepted' || kind === 'Not accepted'))) return [];
			// Whoever applied was interested.
			if (kind === 'Interest form' && all.some(row => row.kind === 'Applied')) return [];
			return [n > 1 && kind === 'Attended' ? `${KINDS[kind]} ${n}` : KINDS[kind]];
		});
		if (settled === 'unclear') said.push('decision unclear');
		const ended = program === 'AISF' ? all.map(row => row.detail ?? '').find(detail => ENDED.test(detail)) : undefined;
		if (ended) said.push(ended[0].toLowerCase() + ended.slice(1));
		return { ...at, line: `${label}: ${said.join(', ')}` };
	});
	// A fellow is said by that term's line for the program.
	const said = new Set([...groups].filter(([, group]) => partIn(group.rows)).map(([key]) => key));
	const held = new Map<string, string[]>();
	for (const { role, term } of roles.filter(one => !(one.role === 'Fellow' && said.has(`${one.program}|${one.term}`))).sort((a, b) => order(b.term) - order(a.term))) if (!held.get(role)?.includes(term)) held.set(role, [...(held.get(role) ?? []), term]);
	const rank = (role: string) => { const at = ROLE_ORDER.indexOf(role); return at < 0 ? ROLE_ORDER.length : at; };
	const all = [...[...held].map(([role, terms]) => ({ at: order(terms[0]), rank: rank(role), day: '', line: `${role}, ${terms.join(', ')}` })), ...lines]
		.sort((a, b) => b.at - a.at || a.rank - b.rank || b.day.localeCompare(a.day)).map(one => one.line);
	return all.length > most ? [...all.slice(0, most), `${all.length - most} more`] : all;
}

/** What one look-up or note puts under a reply: people, or a question about a note. `asked` is the name it searched for
 * when several people fit, so they are only candidates; `name` is who a question is about. `saved` is the note just saved. */
export type Shown = { saved?: Block[]; people?: { record: string; name: string; blocks: Block[] }[]; asked?: string; question?: Block[]; name?: string };

/** Everything the look-ups for one reply found, as it is shown: each person once, and no candidates for a name once
 * another look-up said who it was, or narrowed it down. */
export function together(found: Shown[]): Block[] {
	const known = found.flatMap(one => (one.asked ? [] : [...(one.people ?? []), ...(one.name ? [{ name: one.name }] : [])]));
	const kept = found.filter((one, i) => !one.asked || !possible([...known, ...found.slice(i + 1).flatMap(later => (later.asked ? later.people ?? [] : []))], one.asked).length);
	const people = new Map(kept.flatMap(one => one.people ?? []).map(person => [person.record, person.blocks]));
	const parts = [
		// The note just saved comes before whoever it is about, also when they were looked up as well.
		...[...people].map(([record, blocks]) => [...kept.flatMap(one => (one.people?.some(person => person.record === record) ? one.saved ?? [] : [])), ...blocks]),
		...kept.flatMap(one => (one.people || !(one.saved || one.question) ? [] : [[...(one.saved ?? []), ...(one.question ?? [])]]))
	];
	return parts.flatMap((blocks, i) => (i ? [{ type: 'divider' }, ...blocks] : blocks));
}

export const escaped = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);
const said = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });

/** Words alone, to tell whether a quote was really written: he'd and he would are the same. */
const spoken = (text: string) => ` ${text.toLowerCase().replace(/&amp;/g, '&').replace(/[\u2018\u2019]/g, "'").replace(/n't\b/g, ' not').replace(/'d\b/g, ' would').replace(/'ll\b/g, ' will').replace(/'re\b/g, ' are').replace(/'ve\b/g, ' have').replace(/'m\b/g, ' am').replace(/'s\b/g, ' is').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
const QUOTE = /[\u201c"]([^\u201c\u201d"]+)[\u201d"]/g;
/** What is wrong with a note, or nothing. It has to quote whoever wrote it, word for word but for what is in square
 * brackets, and outside the quotes it may not guess at he or she. `wrote` is what they wrote. */
export function misquoted(note: string, wrote: string[]): string | undefined {
	const quotes = [...note.matchAll(QUOTE)].map(match => match[1]);
	if (!quotes.length) return 'it has no quote. Put their own words in double quotes, with who said it and about whom around them.';
	const said = wrote.map(spoken);
	for (const quote of quotes) for (const part of quote.split(/\[[^\]]*\]|\u2026|\.{3}/)) {
		const words = spoken(part);
		if (words.trim() && !said.some(text => text.includes(words))) return `they did not write "${part.trim()}". Quote only words they wrote, in order, and put anything else in square brackets or outside the quotes.`;
	}
	if (/\b(he|she|him|her|his|hers)\b/i.test(note.replace(QUOTE, ''))) return 'outside the quotes it says he or she. Use the name, or they.';
}
/** What one person wrote in the conversation Claude is given, where each message is headed with its writer's name and the time. */
export const wroteIn = (turns: string[], name: string) => turns.flatMap(turn => turn.split(/\n(?=\[[^\]\n]+\]\n)|\n\n(?=[(<])/).filter(part => part.trimStart().startsWith(`[${name},`)).map(part => part.slice(part.indexOf(']') + 1).trim()));

type Block = Record<string, unknown>;
const section = (text: string): Block => ({ type: 'section', text: { type: 'mrkdwn', text: cut(text, 2900) } });
export const button = (label: string, id: string, extra: object): object => ({ type: 'button', text: { type: 'plain_text', text: cut(label, 75) }, action_id: id, ...extra });

/** A person as Slack shows them: who they are, what they have done with MAIA, what exec said before, and the pages to open. */
export function card(p: OnFile, past: string[], notes: ExecNote[], links: { label: string; url: string }[]): Block[] {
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
export function short(p: OnFile, past: string[], notes: ExecNote[], links: { label: string; url: string }[]): Block {
	const who = [`*${escaped(p.name)}*`, escaped(about(p))].filter(Boolean).join(', ');
	const earlier = notes.slice(0, 2).map(n => `Earlier note by ${escaped(n.by)}, ${said(n.date)}: ${escaped(cut(n.note, 200))}`);
	return {
		...section([who, past.length ? past.slice(0, 2).map(escaped).join('. ') : 'Nothing on file with MAIA yet', ...earlier, ...(notes.length > 2 ? [`${notes.length - 2} more ${notes.length === 3 ? 'note' : 'notes'}`] : [])].join('\n')),
		...(links[0] ? { accessory: button(links[0].label, `link:${p.maiaId}:short`, { url: links[0].url }) } : {})
	};
}

/** A note just saved, word for word, with a button to where it can be read and a line saying where that is. */
export const savedNote = (note: string, url: string, where?: string): Block[] => [
	{ ...section(escaped(cut(note, 1500)).split('\n').map(line => `> ${line}`).join('\n')), accessory: button('See Note', 'link:note', { url }) },
	...(where ? [{ type: 'context', elements: [{ type: 'mrkdwn', text: where }] }] : [])
];

/** Atlas's words above a note once its question has been answered: without what they said about the question, or about
 * the note being saved when it was dropped. Nothing may be left. */
export const answered = (text: string, dropped: boolean) => text.split('\n').map(line => line.split(/(?<=[.!?])\s+/)
	.filter(part => !/\b(buttons?|(isn't|isn’t|not) (yet )?linked|(which|right|pick|choose|confirm)\b.*\b(one|person|it is|is it|you mean|is meant))\b/i.test(part) && !(dropped && /\bsaved\b/i.test(part))).join(' ')).join('\n').trim();

/** Asks whoever wrote a note, already saved as row `noteId` of Prospects, which person they mean. Each answer is a button; `u` is the only account that may press it. */
export const choose = (noteId: string, name: string, people: OnFile[], asker: string): Block[] => [
	section(people.length === 1
		? `Is it this person? ${escaped([people[0].name, about(people[0]), people[0].emails[0]].filter(Boolean).join(', '))}`
		: [`Which *${escaped(name)}* is this?`, ...people.map(p => `• ${escaped([p.name, about(p), p.emails[0]].filter(Boolean).join(', '))}`)].join('\n')),
	{ type: 'actions', block_id: `note:${noteId}`, elements: [
		...people.map((p, i) => button(people.length === 1 ? 'Yes' : people.filter(one => one.name === p.name).length > 1 ? `${p.name}, ${about(p) || p.maiaId}` : p.name, `note:is:${i}`, { value: JSON.stringify({ note: noteId, record: p.record, u: asker }) })),
		button('Someone New', 'note:new', { value: JSON.stringify({ note: noteId, u: asker }) }),
		button('Drop Note', 'note:drop', { value: JSON.stringify({ note: noteId, u: asker }) })
	] }
];

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** A saved note as a profile shows it, before who wrote it and when: "Maya said Ada Okoro \"runs great aisf sessions\"" on
 * Ada’s own profile is "Ada \"runs great AISF sessions\"". Who said it is left out only when it is the one who wrote the note. */
export function noteLine(note: string, by: string, name: string): string {
	const [first, about] = [by.split(' ')[0], name.split(' ')[0]];
	const said = first ? note.trim().replace(new RegExp(`^(?:${escape(by)}|${escape(first)}) said (?:that )?`), '') : note.trim();
	const own = said.replace(new RegExp(`^${escape(name)}(?=\\W|$)`), about).replace(/\baisf\b/gi, 'AISF').replace(/\bmaia\b/gi, 'MAIA').replace(/\.$/, '');
	return own.charAt(0).toUpperCase() + own.slice(1);
}
