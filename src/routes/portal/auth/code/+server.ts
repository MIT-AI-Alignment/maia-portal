// Sign-in by the 6-digit code sent with a sign-in link (auth/link). A code works until its
// link expires or five tries have been made against it, whichever comes first.
import { error, json } from '@sveltejs/kit';
import { configured, sql } from '$lib/server/portal/db';
import { hash, startSession } from '$lib/server/portal/session';

const TRIES = 5;

export async function POST({ request, cookies, url }) {
	if (!configured()) error(404);
	const { email, code } = (await request.json()) as { email?: string; code?: string };
	const address = String(email ?? '').trim().toLowerCase();
	const typed = String(code ?? '').replace(/\D/g, '');
	const [person] = await sql()<{ id: string }[]>`select id from portal.people where lower(email) = ${address}`;
	// The answer is the same whether the address, the code or the number of tries is the problem.
	if (!person || typed.length !== 6) error(401, 'That code is not right.');
	const given = await hash(`${person.id}:${typed}`);
	// The try is counted and the codes read in one statement, so tries sent together are counted one after another.
	const codes = await sql()<{ code_hash: string | null }[]>`
		update portal.login_links set attempts = attempts + 1
		where person_id = ${person.id} and expires_at > now() and attempts < ${TRIES} returning code_hash`;
	if (!codes.some(code => code.code_hash === given)) error(401, 'That code is not right.');
	// A code is used once, unlike the link beside it, which mail scanners open first.
	await sql()`delete from portal.login_links where person_id = ${person.id}`;
	await startSession(cookies, url, person.id);
	return json({ ok: true });
}
