// Works out who each row of MAIA's Airtable tables is about, for the Person column, which holds that person's MAIA ID.
// The scheduled run (server/portal/personColumn.ts) reads and writes; nothing here does. Only an address decides, never a name.
import { GUEST, type Finding } from './attendanceSync.ts';

type Fields = Record<string, unknown>;
/** A row as it bears on one Person column. `person` is what the column holds now. */
export type PersonRow = { id: string; created: string; person: string; emails: string[]; name: string };
export type PersonTable = { where: string; /** Someone new gets a MAIA People record. */ adds?: boolean };

const low = (value: unknown) => String(value ?? '').trim().toLowerCase();
export const isAddress = (value: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value);

/** Every address in MAIA People and the MAIA ID it leads to, or null for one that two people have. A record merged into
 * another leads to that one. */
export function idsByAddress(records: { id: string; fields: Fields }[]): Map<string, string | null> {
	const byId = new Map(records.map(record => [record.id, record]));
	const found = new Map<string, string | null>();
	for (const record of records) {
		let kept = record;
		for (let hops = 0; hops < 5; hops++) {
			const into = byId.get((kept.fields['Merged Into'] as string[] | undefined)?.[0] ?? '');
			if (!into) break;
			kept = into;
		}
		const id = String(kept.fields['MAIA ID'] ?? '');
		const { fields: f } = record;
		const addresses = [f['MIT Email'], f['Personal Email'], ...String(f['Other Emails'] ?? '').split(/[\s,;]+/), f.Kerberos && `${f.Kerberos}@mit.edu`].map(low).filter(isAddress);
		if (id) for (const address of addresses) found.set(address, found.has(address) && found.get(address) !== id ? null : id);
	}
	return found;
}

/** A row's addresses usually lead to one person. When they lead to several, or to an address two people have, nobody is picked. */
function whose(emails: string[], ids: Map<string, string | null>) {
	const led = emails.map(low).filter(isAddress).flatMap(address => (ids.has(address) ? [ids.get(address)!] : []));
	return led.includes(null as never) || new Set(led).size > 1 ? null : led[0];
}

/** What to do with a table's rows: IDs to fill in, people to add first, and what a person has to look at. A filled cell is
 * never changed. A row under ten minutes old waits for the next run, since a form's own automation may be adding the person. */
export function planPerson(table: PersonTable, rows: PersonRow[], ids: Map<string, string | null>, now = Date.now()) {
	const known = new Set(ids.values());
	const fill: { id: string; person: string }[] = [], add: PersonRow[] = [];
	let nobody = 0, several = 0, differ = 0, unknown = 0;
	for (const row of rows) {
		if (row.person === GUEST) continue;
		const person = whose(row.emails, ids);
		if (row.person) {
			if (!known.has(row.person)) unknown++;
			else if (person && person !== row.person) differ++;
		} else if (person) fill.push({ id: row.id, person });
		else if (person === null) several++;
		else if (row.emails.some(email => isAddress(low(email)))) {
			if (!table.adds) nobody++;
			else if (now - Date.parse(row.created) > 10 * 60_000) add.push(row);
		}
	}
	const rowsOf = (n: number) => `${n} ${n === 1 ? 'row' : 'rows'}`;
	const findings: Finding[] = [
		...(nobody ? [`${rowsOf(nobody)} with an address nobody in MAIA People has`] : []),
		...(several ? [`${rowsOf(several)} with addresses that lead to more than one person`] : []),
		...(differ ? [`${rowsOf(differ)} where Person and the address are different people`] : []),
		...(unknown ? [`${rowsOf(unknown)} with a MAIA ID that isn't in MAIA People`] : [])
	].map(detail => ({ what: table.where, detail: `${detail}.` }));
	return { fill, add, findings };
}
