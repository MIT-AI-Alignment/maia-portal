// Reading and writing the tables of the MAIA People base, for role changes (roleChanges.ts) and exec's notes (execNotes.ts).
import { headers } from './maiaPeople.ts';

export const BASE = 'https://api.airtable.com/v0/appsXTn00J4MHSPWb';
export const INVOLVEMENT = `${BASE}/tblJ6u9Y7XQgLeXni`;
export const PEOPLE = `${BASE}/tblNp7yj8b90SOEXk`;
export const HISTORY = `${BASE}/tblJkAJFjLUfOyBLt`;

type Row = { id: string; createdTime?: string; fields: Record<string, unknown> };

export async function airtable(url: string | URL, init: RequestInit = {}) {
	const response = await fetch(url, { ...init, headers: headers(), signal: AbortSignal.timeout(15000) });
	if (!response.ok) throw new Error(`Airtable responded ${response.status}: ${(await response.text()).slice(0, 200)}`);
	return response.json();
}

export async function list(url: string, formula: string, fields: string[]) {
	const found: Row[] = [];
	let offset: string | undefined;
	do {
		const page = new URL(url);
		page.searchParams.set('filterByFormula', formula);
		for (const field of fields) page.searchParams.append('fields[]', field);
		if (offset) page.searchParams.set('offset', offset);
		const answer = (await airtable(page)) as { records: Row[]; offset?: string };
		found.push(...answer.records);
		offset = answer.offset;
	} while (offset);
	return found;
}
