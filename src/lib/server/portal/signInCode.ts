// Makes a sign-in code and link for someone and emails them. auth/link offers Slack first; the support form comes straight here.
import { env } from '$env/dynamic/private';
import { sql } from './db';
import { hash, randomToken } from './session';
import { signInEmail } from './signInEmail';

export const MINUTES = 15;

/** A new code and link, or nothing when this person was given one in the last minute. */
export async function newCode(personId: string, origin: string): Promise<{ code: string; link: string } | undefined> {
	const [recent] = await sql()`select 1 from portal.login_links where person_id = ${personId} and created_at > now() - interval '1 minute'`;
	if (recent) return undefined;
	const token = randomToken();
	const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0');
	await sql()`
		insert into portal.login_links (token_hash, person_id, expires_at, code_hash)
		values (${await hash(token)}, ${personId}, now() + make_interval(mins => ${MINUTES}), ${await hash(`${personId}:${code}`)})`;
	return { code, link: `${origin}/portal/auth/link?token=${token}` };
}

export async function mailCode(to: string, made: { code: string; link: string }): Promise<boolean> {
	const sent = await fetch('https://api.resend.com/emails', {
		method: 'POST',
		headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
		body: JSON.stringify({ from: env.PORTAL_MAIL_FROM, to, ...signInEmail(made) })
	});
	if (!sent.ok) console.error('Portal sign-in email failed', sent.status);
	return sent.ok;
}
