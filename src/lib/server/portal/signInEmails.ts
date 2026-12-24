// Whose account an address signs in to: the one with it on the roster, else the one it was added to (emailChange.ts).
import { sql } from './db.ts';

// Before its migration has run there is no table of added addresses, and everyone signs in as before.
const missing = (problem: unknown) => { if ((problem as { code?: string }).code === '42P01') return []; throw problem; };

export type Account = { id: string; name: string; email: string; role: string; unlisted: boolean | null };
export async function accountOf(address: string): Promise<Account | undefined> {
	const email = address.trim().toLowerCase();
	if (!email) return undefined;
	const [own] = await sql()<Account[]>`select id, name, email, role, unlisted from portal.people where lower(email) = ${email}`;
	if (own) return own;
	const [added] = await sql()<Account[]>`
		select p.id, p.name, p.email, p.role, p.unlisted from portal.sign_in_emails s join portal.people p on p.id = s.person_id where s.email = ${email}`.catch(missing);
	return added;
}

/** The addresses someone has added. */
export const addedEmails = async (personId: string): Promise<string[]> =>
	(await sql()<{ email: string }[]>`select email from portal.sign_in_emails where person_id = ${personId}`.catch(missing) as { email: string }[]).map(row => row.email);
