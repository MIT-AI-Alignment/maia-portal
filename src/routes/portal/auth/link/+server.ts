// Sign-in by a 6-digit code and a link, sent together: by email (RESEND_API_KEY and
// PORTAL_MAIL_FROM) or by a Slack DM from Atlas (ATLAS_SLACK_TOKEN). With both set up the person
// chooses on the sign-in page (`by`); a Slack message that cannot be delivered goes by email instead.
// Everyone on the Community page may have one (gate.ts). Either proves the person reads what MAIA has for them. Once per browser, since the
// session that follows lasts six months. On localhost with neither set up, the code and
// link are printed to the server log instead. The code is typed in at auth/code.
import { error, json, redirect } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { configured, sql } from '$lib/server/portal/db';
import { hash, local, randomToken, startSession } from '$lib/server/portal/session';
import { canMessage, codeBlocks, directMessage } from '$lib/server/portal/atlas';
import { isExample } from '$lib/portal/model';
import { emailsStrangers, maySignIn } from '$lib/server/portal/gate';
import { noAccountEmail } from '$lib/server/portal/noAccountEmail';
import { SUPPORT_FORM } from '$lib/portal/forms';
import { NO_LOGIN } from '$lib/portal/portalForms';
import { signInEmail } from '$lib/server/portal/signInEmail';

const MINUTES = 15;

export async function POST({ request, url }) {
	if (!configured()) error(404);
	const { email, by } = (await request.json()) as { email?: string; by?: string };
	const address = String(email ?? '').trim().toLowerCase();
	const [person] = await sql()<{ id: string; name: string; unlisted: boolean | null }[]>`select id, name, unlisted from portal.people where lower(email) = ${address}`;
	// The answer is the same whether or not the address is on the roster.
	if (!person) {
		await noAccount(address, url);
		return json({ ok: true });
	}
	// Nobody else is sent a code by either route (gate.ts).
	if (!maySignIn(person)) return json({ ok: true });
	const [recent] = await sql()`select 1 from portal.login_links where person_id = ${person.id} and created_at > now() - interval '1 minute'`;
	if (recent) return json({ ok: true });

	const token = randomToken();
	const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0');
	await sql()`
		insert into portal.login_links (token_hash, person_id, expires_at, code_hash)
		values (${await hash(token)}, ${person.id}, now() + make_interval(mins => ${MINUTES}), ${await hash(`${person.id}:${code}`)})`;
	const link = `${url.origin}/portal/auth/link?token=${token}`;
	// Example accounts belong to nobody: nothing is sent for them.
	if (isExample(person.id)) return json({ ok: true });
	const mail = !!env.RESEND_API_KEY && !!env.PORTAL_MAIL_FROM;
	const slack = by !== 'email' || !mail;
	const messaged = slack && canMessage() && (await directMessage({ id: person.id, email: address }, `${code} is your MAIA portal sign-in code. It works for ${MINUTES} minutes.`, codeBlocks(code, link, MINUTES), true));
	if (mail && !messaged) {
		const sent = await fetch('https://api.resend.com/emails', {
			method: 'POST',
			headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
			body: JSON.stringify({
				from: env.PORTAL_MAIL_FROM, to: address, ...signInEmail({ name: person.name, code, link, minutes: MINUTES })
			})
		});
		if (!sent.ok) console.error('Portal sign-in email failed', sent.status);
	} else if (!messaged && local(url)) {
		console.log(`Portal sign-in for ${address}: code ${code}, or ${link}`);
	}
	return json({ ok: true });
}

// An address with no account is emailed, at most once a day, that it has none and where to ask for one.
// Held back while PORTAL_ONLY is set, like everything else the portal sends (gate.ts).
async function noAccount(address: string, url: URL) {
	if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(address)) return;
	const form = new URL(SUPPORT_FORM, url);
	form.searchParams.set('topic', NO_LOGIN);
	// After the #, which browsers keep to themselves, so the address is not in any server's log.
	form.hash = `email=${encodeURIComponent(address)}`;
	if (!env.RESEND_API_KEY || !env.PORTAL_MAIL_FROM || !emailsStrangers()) {
		if (local(url)) console.log(`Portal sign-in for ${address}: no account; would email ${form}`);
		return;
	}
	const key = await hash(`no-account:${address}`);
	const [claimed] = await sql()`
		insert into portal.no_account_mail (email_hash) values (${key})
		on conflict (email_hash) do update set sent_at = now() where portal.no_account_mail.sent_at < now() - interval '1 day'
		returning 1`;
	if (!claimed) return;
	const sent = await fetch('https://api.resend.com/emails', {
		method: 'POST',
		headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
		body: JSON.stringify({ from: env.PORTAL_MAIL_FROM, to: address, ...noAccountEmail({ address, form: form.toString() }) })
	});
	if (!sent.ok) console.error('Portal no-account email failed', sent.status);
}

export async function GET({ cookies, url }) {
	if (!configured()) error(404);
	const token = url.searchParams.get('token') ?? '';
	// Not single-use: mail scanners often open links before the person does. It expires instead.
	const [link] = await sql()<{ person_id: string }[]>`
		select person_id from portal.login_links where token_hash = ${await hash(token)} and expires_at > now()`;
	if (!link) redirect(302, '/portal/login/?problem=link');
	await sql()`delete from portal.login_links where expires_at < now()`;
	await startSession(cookies, url, link.person_id);
	redirect(302, '/portal/');
}
