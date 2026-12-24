// #exec-atlas: exec write about people they have met, and Atlas files it in MAIA People. Each note is a row of its
// Prospects table (Channel "Exec note", the note in Detail, who wrote it in Source, the Slack message in Record Link),
// saved at once so none is lost, and linked to the person when that is certain:
//   - an address in the message that is on a MAIA People record links it straight away;
//   - a name alone never does. The records it could mean go back as buttons, for whoever wrote the note to press;
//   - someone new with an address gets a MAIA People record and the next MAIA ID. Without one, the row waits under
//     their name until an address comes. An address that is not linked yet is kept as the last line of Detail.
// Notes are given only to exec, in a direct message or exec's own channels (ask.ts), and on the person's portal profile (api/notes). Anyone with access to the
// MAIA People base can read them there. Needs PORTAL_PEOPLE_TOKEN with write access to that base.
import { env } from '$env/dynamic/private';
import { dayKey } from '../../portal/format.ts';
import { about, card, choose, escaped, lastActive, misquoted, pastLines, possible, savedNote, short, type Past, type ExecNote, type OnFile, type Shown } from '../../portal/execNotes.ts';
import { involvementTerm } from '../../portal/involvement.ts';
import { CURRENT, ROLES_HELD } from '../../portal/roleRows.ts';
import { sql } from './db.ts';
import { historyOf, quote, recordsOf } from './maiaPeople.ts';
import { BASE, HISTORY, PEOPLE, airtable, list } from './maiaBase.ts';

const TABLE = 'tblxNhGmooRhl4Bkg';
const PROSPECTS = `${BASE}/${TABLE}`;
const CHANNEL = 'Exec note';
const SOURCE = 'Atlas, note by ';
const FIELDS = ['MAIA ID', 'Full Name', 'First Name', 'Last Name', 'Kerberos', 'MIT Email', 'Personal Email', 'Other Emails', 'Class Year', 'Expected Grad Year', 'Degree Type', 'Field of Study', 'Standing', 'Merged Into'];
/** How many people a question offers, so the message stays readable. */
const OFFERED = 5;

type Row = { id: string; createdTime?: string; fields: Record<string, unknown> };
type Block = Record<string, unknown>;
/** What Claude is told, and what goes under the reply. */
export type Filed = { text: string; shown?: Shown };
/** How many people of one name are shown, and how many are told to Claude. */
const [CARDS, TOLD] = [3, 12];

export const notesReady = () => !!env.PORTAL_PEOPLE_TOKEN;
const isAddress = (text: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(text);
const address = (text = '') => { const clean = text.trim().toLowerCase(); return isAddress(clean) ? clean : ''; };
const kerberosOf = (email: string) => (email.endsWith('@mit.edu') ? email.split('@')[0] : '');
const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : undefined);
const number = (value: unknown) => (typeof value === 'number' ? value : undefined);

const personOf = ({ id, fields: f }: Row): OnFile => ({
	record: id, maiaId: String(f['MAIA ID'] ?? ''), name: text(f['Full Name']) ?? ([f['First Name'], f['Last Name']].filter(Boolean).join(' ') || 'No name on file'),
	emails: [f['MIT Email'], f['Personal Email'], ...(text(f['Other Emails']) ?? '').split(/[\s,;]+/)].map(text).filter((one): one is string => !!one).map(one => one.toLowerCase()),
	kerberos: text(f.Kerberos)?.toLowerCase(), classYear: number(f['Class Year']), gradYear: number(f['Expected Grad Year']),
	degree: text(f['Degree Type']), major: text(f['Field of Study']), standing: text(f.Standing)
});

/** The people an address belongs to: one, unless MAIA People has a duplicate. */
const byAddress = async (email: string) => (await recordsOf({ id: email, email }, FIELDS)).map(row => personOf(row as Row));

/** The people a name could mean, whoever did something with MAIA most recently first. */
async function byName(name: string): Promise<OnFile[]> {
	const asked = name.toLowerCase().split(/[^\p{L}\p{N}'-]+/u).filter(word => word.length > 1);
	if (!asked.length) return [];
	const rows = await list(PEOPLE, `AND(OR(${asked.map(word => `FIND(${quote(word)}, LOWER({Full Name} & ' ' & {First Name} & ' ' & {Last Name}))`).join(', ')}), {Merged Into} = '')`, FIELDS);
	const fits = possible(rows.map(personOf), name).sort((a, b) => b.maiaId.localeCompare(a.maiaId));
	if (fits.length < 2) return fits;
	// A name with more people than this needs an address anyway.
	const some = fits.slice(0, 50);
	const past = await list(HISTORY, `AND(${CURRENT}, OR(${some.map(p => `{Person} = ${quote(p.maiaId)}`).join(', ')}))`, ['Person', 'Kind', 'Term', 'Date']).catch(() => [] as Row[]);
	const last = new Map(some.map(p => [p.record, lastActive(past.filter(row => (row.fields.Person as string[] | undefined)?.includes(p.record)).map(({ fields: f }): Past => ({ kind: String(f.Kind ?? ''), term: text(f.Term), date: text(f.Date) })))]));
	return [...some.sort((a, b) => last.get(b.record)!.localeCompare(last.get(a.record)!)), ...fits.slice(50)];
}

const record = async (id: string) => personOf((await airtable(`${PEOPLE}/${encodeURIComponent(id)}`)) as Row);

const WAITING = /\n\nEmail: (\S+)$/;
const noteOf = ({ id, fields: f }: Row): ExecNote => {
	const detail = text(f.Detail) ?? '';
	return {
		id, name: text(f.Name) ?? '', note: detail.replace(WAITING, ''), link: text(f['Record Link']), by: (text(f.Source) ?? '').replace(SOURCE, ''), date: text(f.Date) ?? '', email: detail.match(WAITING)?.[1], person: (f.Person as string[] | undefined)?.[0]
	};
};
/** Every note exec have written, newest first. */
const notes = async () => (await list(PROSPECTS, `{Channel} = ${quote(CHANNEL)}`, ['Name', 'Detail', 'Source', 'Date', 'Person', 'Record Link'])).sort((a, b) => (b.createdTime ?? '').localeCompare(a.createdTime ?? '')).map(noteOf);

/** What exec have written about someone in the portal, newest first. Null when no single MAIA People record is theirs. */
export async function notesOn(person: { id: string; email: string }): Promise<{ note: string; by: string; date: string; link?: string }[] | null> {
	const [records, all] = await Promise.all([recordsOf(person), notes()]);
	if (records.length !== 1) return null;
	return all.filter(one => one.person === (records[0] as Row).id).map(({ note, by, date, link }) => ({ note, by, date, link }));
}

const origin = () => (env.PORTAL_ORIGIN || 'https://portal.mitaialignment.org').replace(/\/$/, '');
/** Where someone's portal profile opens, if they have one. */
async function profileOf(p: OnFile): Promise<string | undefined> {
	const accounts = await sql()<{ id: string }[]>`select id from portal.people where lower(email) in ${sql()([...p.emails, ''])} or lower(id) = ${p.kerberos ?? ''}`;
	return accounts.length === 1 ? `${origin()}/portal/people/?person=${encodeURIComponent(accounts[0].id)}` : undefined;
}
const rowUrl = (id: string) => `https://airtable.com/appsXTn00J4MHSPWb/${TABLE}/${id}`;
/** Where a linked note can be read, in words. */
const placed = (profile?: string) => (profile ? 'Saved in Prospects in MAIA People. Exec can also read it on their portal profile.' : 'Saved in Prospects in MAIA People. They have no portal profile.');
/** The note just saved about someone, as the reply shows it. */
async function savedOn(p: OnFile, row: string, note: string, where?: string): Promise<Block[]> {
	try {
		const profile = await profileOf(p);
		return savedNote(note, profile ?? rowUrl(row), where ?? placed(profile));
	} catch (problem) {
		console.error('A portal profile could not be looked up', problem);
		return savedNote(note, rowUrl(row), where ?? 'Saved in Prospects in MAIA People.');
	}
}

/** Someone as Slack shows them: their past with MAIA, earlier notes and the pages to open. `few` keeps it to a few
 * lines, and `but` leaves out the note just written. */
async function shown(p: OnFile, few: boolean, but?: string): Promise<{ record: string; name: string; blocks: Block[]; told: string }> {
	const [history, roles, said, profile] = await Promise.all([
		p.maiaId ? historyOf(p.maiaId) : [],
		list(HISTORY, `AND({Person} = ${quote(p.maiaId)}, ${ROLES_HELD})`, ['Person', 'Role', 'Term', 'Program']).catch(() => [] as Row[]),
		notes(),
		profileOf(p)
	]);
	const held = roles.filter(row => (row.fields.Person as string[] | undefined)?.includes(p.record)).map(row => ({ role: String(row.fields.Role ?? ''), term: String(row.fields.Term ?? ''), program: String(row.fields.Program ?? '') })).filter(row => row.role);
	const [past, earlier] = [pastLines(history, held), said.filter(note => note.person === p.record && note.id !== but)];
	const links = [
		...(profile ? [{ label: 'Open Profile', url: profile }] : []),
		{ label: 'Open in Airtable', url: `https://airtable.com/appsXTn00J4MHSPWb/tblNp7yj8b90SOEXk/${p.record}` }
	];
	const told = earlier.length ? `Exec's notes on them: ${earlier.slice(0, 5).map(one => `${one.by} on ${one.date}: ${one.note}`).join('; ')}.` : 'Exec have no other notes on file about them.';
	return { record: p.record, name: p.name, told, blocks: few ? [short(p, past, earlier, links)] : card(p, past, earlier, links) };
}

/** The same once a note is saved, when failing to read their history must not make it look unsaved. */
const shownAfter = (p: OnFile, few: boolean, but: string) => shown(p, few, but).catch(problem => { console.error('History could not be read after a note was saved', problem); return undefined; });
const UNREAD = 'The note is saved, so do not ask for it again. Their history could not be read just now: say so in a few words.';

/** Puts a note on someone's record, under the name they have there. */
const link = (note: { id: string; note: string }, p: OnFile) => airtable(`${PROSPECTS}/${note.id}`, { method: 'PATCH', body: JSON.stringify({ fields: { Person: [p.record], Name: p.name, Detail: note.note } }) });

/** Adds someone new to MAIA People with the next MAIA ID, checked afterwards in case a form took it at the same
 * moment (docs/airtable/assign-maia-id.js does the same). */
export async function addPerson(name: string, email: string): Promise<OnFile> {
	const [first, ...rest] = name.trim().split(/\s+/);
	const newest = new URL(PEOPLE);
	newest.search = new URLSearchParams({ 'sort[0][field]': 'MAIA ID', 'sort[0][direction]': 'desc', maxRecords: '1' }).toString();
	let next = Number(String(((await airtable(newest)) as { records: Row[] }).records[0]?.fields['MAIA ID'] ?? '').slice(1)) + 1;
	if (!(next > 1)) throw new Error('No MAIA ID to count from');
	const id = () => `M${String(next).padStart(5, '0')}`;
	const kerberos = kerberosOf(email);
	const { records: [made] } = (await airtable(PEOPLE, { method: 'POST', body: JSON.stringify({ records: [{ fields: {
		'MAIA ID': id(), 'First Name': first, 'Last Name': rest.join(' '), 'Full Name': name.trim(), ...(kerberos ? { Kerberos: kerberos, 'MIT Email': email } : { 'Personal Email': email })
	} }] }) })) as { records: (Row & { createdTime: string })[] };
	for (let tries = 0; tries < 5; tries++) {
		const page = new URL(PEOPLE);
		page.searchParams.set('filterByFormula', `{MAIA ID} = ${quote(id())}`);
		const same = ((await airtable(page)) as { records: (Row & { createdTime: string })[] }).records.sort((a, b) => a.createdTime.localeCompare(b.createdTime) || a.id.localeCompare(b.id));
		if (same.length < 2 || same[0].id === made.id) break;
		next += 1;
		await airtable(`${PEOPLE}/${made.id}`, { method: 'PATCH', body: JSON.stringify({ fields: { 'MAIA ID': id() } }) });
	}
	return record(made.id);
}

/** What Claude is told about a person, without what is already shown under the reply. */
const brief = (p: OnFile) => `${p.name} (${p.maiaId}${p.emails[0] ? `, ${p.emails[0]}` : ''})`;

/** Someone's history, by address, MAIA ID or name. A name can mean several people: they are candidates, and shown in
 * a few lines each unless a second look-up says which one it is (`together`). */
export async function findPerson(asked: { name?: string; email?: string; maia_id?: string }, few: boolean): Promise<Filed> {
	const [email, ids] = [address(asked.email), [...new Set(asked.maia_id?.toUpperCase().match(/\bM\d+\b/g) ?? [])].slice(0, CARDS)];
	if (!email && !ids.length && !asked.name?.trim()) {
		const all = await notes();
		return { text: all.length ? `${all.length} notes so far, the newest first: ${all.slice(0, 20).map(note => `[row ${note.id}] ${note.name}, by ${note.by} on ${note.date}: ${note.note}`).join('; ')}` : 'Exec have not written about anyone yet.' };
	}
	const exact = ids.length ? (await list(PEOPLE, `OR(${ids.map(id => `{MAIA ID} = ${quote(id)}`).join(', ')})`, FIELDS)).map(personOf) : email ? await byAddress(email) : [];
	const found = exact.length ? exact : asked.name?.trim() ? await byName(asked.name) : [];
	const called = asked.name?.trim() || (found.length === 1 ? found[0].name : '');
	const waiting = called ? possible((await notes()).filter(note => !note.person), called) : [];
	const loose = waiting.length ? ` Notes under that name not linked to anyone in MAIA People, which are not shown under your reply, so quote each one word for word when they ask about the person or what was said: ${waiting.slice(0, 5).map(note => `[row ${note.id}] ${note.name}, by ${note.by} on ${note.date}: ${note.note}`).join('; ')}.` : '';
	if (!found.length) return { text: `Nobody in MAIA People fits.${loose}` };
	if (found.length === 1) {
		const one = await shown(found[0], few);
		return {
			text: `${exact.length ? 'Matched exactly' : 'Matched by name only, so it may be someone else of that name'}: ${brief(found[0])}. Their history and buttons are shown under your reply: do not repeat them. ${one.told}${loose}`,
			shown: { people: [one] }
		};
	}
	const told = found.slice(0, TOLD).map(p => `${p.name}, ${p.maiaId}${about(p) ? `, ${about(p)}` : ''}${p.emails[0] ? `, ${p.emails[0]}` : ''}`).join('; ');
	return {
		text: `${found.length} people fit, the most recently active first: ${told}${found.length > TOLD ? '; and others' : ''}. If you can tell which one is meant, call person_history again with their maia_id: only they will be shown, so do not mention the others. If what was said rules some out, such as a class year, call it again with the maia_id of each who is left. If not, the first ${Math.min(CARDS, found.length)} are shown under your reply: ask which one is meant.${loose}`,
		shown: { asked: asked.name?.trim() || found[0].name, people: await Promise.all(found.slice(0, CARDS).map(p => shown(p, true))) }
	};
}

/** Saves one note about one person, and links it when an address says who it is. */
export async function saveNote(by: { name: string; slack: string; wrote: string[] }, asked: { name?: string; email?: string; maia_id?: string; note?: string }, from: string | undefined, now: Date, few: boolean): Promise<Filed> {
	const [name, note, email] = [asked.name?.trim() ?? '', asked.note?.trim() ?? '', address(asked.email)];
	if (!name || !note) return { text: 'Not saved. Ask who it is about and what they want to say.' };
	const wrong = misquoted(note, by.wrote);
	if (wrong) return { text: `Not saved: ${wrong} Call save_person_note again with that put right.` };
	if (asked.email?.trim() && !email) return { text: 'Not saved: that is not a full email address. Ask for it again, or save without it.' };
	const id = asked.maia_id?.toUpperCase().match(/\bM\d+\b/)?.[0];
	const [exact, named] = await Promise.all([email ? byAddress(email) : id ? list(PEOPLE, `{MAIA ID} = ${quote(id)}`, FIELDS).then(rows => rows.map(personOf)) : [], byName(name)]);
	const today = dayKey(now);
	const { records: [row] } = (await airtable(PROSPECTS, { method: 'POST', body: JSON.stringify({ typecast: true, records: [{ fields: {
		Name: exact.length === 1 ? exact[0].name : name, Date: today, Term: involvementTerm(today).term, Channel: CHANNEL, Source: `${SOURCE}${by.name}`,
		Detail: email && exact.length !== 1 ? `${note}\n\nEmail: ${email}` : note, ...(from ? { 'Record Link': from } : {}), ...(exact.length === 1 ? { Person: [exact[0].record] } : {})
	} }] }) })) as { records: Row[] };
	if (exact.length === 1) {
		const one = await shownAfter(exact[0], few, row.id);
		return { text: `Saved and linked to ${brief(exact[0])}. ${one ? `The note, where it is kept and their history are shown under your reply: do not repeat them.` : UNREAD}`, shown: { saved: await savedOn(exact[0], row.id, note), ...(one ? { people: [one] } : { name: exact[0].name }) } };
	}
	const could = exact.length ? exact : named;
	if (could.length) return {
		text: `Saved, but only a name says who it is about. The note is shown under your reply, and buttons ask ${could.length === 1 ? 'if it is the one person of that name' : 'which person it is'}${could.length > OFFERED ? `; ${could.length} fit and ${OFFERED} are shown, so an email address would settle it` : ''}. Reply only that it is saved for ${name}: the buttons ask the rest, and your words stay after one is pressed.`,
		shown: { name, saved: savedNote(note, rowUrl(row.id)), question: choose(row.id, name, could.slice(0, OFFERED), by.slack) }
	};
	if (!email) return { text: `Saved under ${name}, who is not in MAIA People. The note is shown under your reply. An email address gets them a MAIA ID: say so in a few words.`, shown: { name, saved: savedNote(note, rowUrl(row.id), 'Saved in Prospects in MAIA People, not linked to anyone yet.') } };
	let made: OnFile;
	try {
		made = await addPerson(name, email);
		await link({ id: row.id, note }, made);
	} catch (problem) {
		console.error('A saved note could not be linked to someone new', problem);
		return { text: `The note is saved under ${name} with their address, so do not ask for it again. Linking it to a record of theirs in MAIA People failed just now. Say both in a few words. If they ask to try again, call add_person_email with row ${row.id} and that address.`, shown: { name, saved: savedNote(note, rowUrl(row.id), 'Saved in Prospects in MAIA People, not linked to a person yet.') } };
	}
	return { text: `Saved. ${name} is new, and is now in MAIA People as ${made.maiaId}. The note is shown under your reply.`, shown: { name, saved: await savedOn(made, row.id, note, `Their MAIA ID is ${made.maiaId}. They have no portal profile yet.`) } };
}

/** An address for someone whose notes wait for one: links the row to its owner, new or not. */
export async function addAddress(asked: { row?: string; email?: string }, few: boolean): Promise<Filed> {
	const email = address(asked.email);
	if (!email) return { text: 'That is not a full email address. Ask for it again.' };
	const note = (await notes()).find(one => one.id === asked.row);
	if (!note) return { text: 'Look the person up first and pass the row id of a note that is not linked yet.' };
	if (note.person) return { text: 'That note is linked to someone already.' };
	const found = await byAddress(email);
	if (found.length > 1) return { text: 'Two MAIA People records have that address. They need merging in Airtable first.' };
	const person = found[0] ?? (await addPerson(note.name, email));
	await link(note, person);
	const one = found.length ? await shownAfter(person, few, note.id) : undefined;
	return { text: `${found.length ? 'Linked to' : 'Added to MAIA People as'} ${brief(person)}.${found.length && !one ? ` ${UNREAD}` : ''}`, shown: { saved: await savedOn(person, note.id, note.note), ...(one ? { people: [one] } : { name: person.name }) } };
}

/** One of `choose`'s buttons: the note is about this person, about someone new, or not wanted. What Slack shows in its place. */
export async function settleNote(what: 'is' | 'new' | 'drop', noteId: string, chosen?: string): Promise<Block[]> {
	const small = (words: string): Block => ({ type: 'context', elements: [{ type: 'mrkdwn', text: words }] });
	const url = `${PROSPECTS}/${encodeURIComponent(noteId)}`;
	const row = (await airtable(url)) as Row;
	if (row.fields.Channel !== CHANNEL) throw new Error('Not a note by exec');
	const note = noteOf(row);
	if (note.person) return [small('That note is linked to someone already.')];
	if (what === 'drop') {
		await airtable(url, { method: 'DELETE' });
		return [small('Note dropped.')];
	}
	if (what === 'is' && chosen) {
		const person = await record(chosen);
		await link(note, person);
		// It is linked by now, whatever can still be read about them.
		const where = await profileOf(person).then(placed, () => 'Saved in Prospects in MAIA People.');
		return [small(`This is ${escaped(person.name)}. ${where}`), ...((await shownAfter(person, true, noteId))?.blocks ?? [small('Their history could not be read just now.')])];
	}
	const email = address(note.email);
	if (!email) return [small('Saved as someone new. Reply with their email when you have it.')];
	// Pressed again after a failure, they may have been added already.
	const there = await byAddress(email);
	const person = there.length === 1 ? there[0] : await addPerson(note.name, email);
	await link(note, person);
	return [small(`Saved. They are new, and are now in MAIA People as ${person.maiaId}.`)];
}
