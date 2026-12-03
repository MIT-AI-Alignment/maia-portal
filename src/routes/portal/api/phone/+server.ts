// Confirming the phone number on someone's profile: text them a six-digit code, then
// check what they type back. Sending needs TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and
// TWILIO_FROM; on localhost without them the code is printed to the server log instead.
import { isExample } from '$lib/portal/model';
import { error, json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { configured, sql } from '$lib/server/portal/db';
import { hash, local, sessionPerson } from '$lib/server/portal/session';

const MINUTES = 10;
const TRIES = 5;
/** A number as the phone network writes it: +1 and ten digits for a US number, or the + form as typed. */
const e164 = (phone: string) => (phone.trim().startsWith('+') ? '+' + phone.replace(/\D/g, '') : '+1' + phone.replace(/\D/g, ''));

export async function POST({ request, cookies, url }) {
	if (!configured()) error(404);
	const personId = await sessionPerson(cookies);
	if (!personId) error(401, 'Sign in again');
	// Example accounts never send real text messages.
	if (isExample(personId)) error(403, 'Not for example accounts.');
	const { step, code } = (await request.json()) as { step?: string; code?: string };
	const [person] = await sql()<{ phone: string | null }[]>`select phone from portal.people where id = ${personId}`;
	const phone = person?.phone ?? '';
	if (!phone) error(409, 'Save a phone number first.');

	if (step === 'send') {
		const [recent] = await sql()`select 1 from portal.phone_codes where person_id = ${personId} and created_at > now() - interval '1 minute'`;
		if (recent) error(429, 'A code was just sent. Wait a minute before asking for another.');
		const fresh = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0');
		const texts = env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM;
		if (!texts && !local(url)) error(503, 'Text messages are not set up yet.');
		await sql()`
			insert into portal.phone_codes (person_id, phone, code_hash, expires_at)
			values (${personId}, ${phone}, ${await hash(fresh + personId)}, now() + make_interval(mins => ${MINUTES}))
			on conflict (person_id) do update set phone = excluded.phone, code_hash = excluded.code_hash, attempts = 0, created_at = now(), expires_at = excluded.expires_at`;
		if (texts) {
			const sent = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`, {
				method: 'POST',
				headers: { authorization: 'Basic ' + btoa(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`), 'content-type': 'application/x-www-form-urlencoded' },
				body: new URLSearchParams({ To: e164(phone), From: env.TWILIO_FROM!, Body: `${fresh} is your MAIA portal code. It works for ${MINUTES} minutes.` })
			});
			if (!sent.ok) {
				console.error('Portal phone code failed', sent.status);
				error(502, 'The text could not be sent. Check the number and try again.');
			}
		} else {
			console.log(`Portal phone code for ${personId}: ${fresh}`);
		}
		return json({ ok: true });
	}

	if (step === 'check') {
		const [row] = await sql()<{ phone: string; code_hash: string; attempts: number }[]>`
			update portal.phone_codes set attempts = attempts + 1 where person_id = ${personId} and expires_at > now() returning phone, code_hash, attempts`;
		if (!row || row.phone !== phone) error(409, 'That code has expired. Ask for a new one.');
		if (row.attempts > TRIES) error(429, 'Too many tries. Ask for a new code.');
		if (row.code_hash !== (await hash(String(code ?? '').replace(/\D/g, '') + personId))) error(409, 'That is not the code we sent.');
		await sql()`update portal.people set "phoneVerified" = ${phone} where id = ${personId}`;
		await sql()`delete from portal.phone_codes where person_id = ${personId}`;
		return json({ ok: true });
	}
	error(400, 'Bad request');
}
