// Sign-in by a 6-digit code and a link, sent together: by email (RESEND_API_KEY and
// PORTAL_MAIL_FROM) or by a Slack DM from Atlas (ATLAS_SLACK_TOKEN). With both set up the person
// chooses on the sign-in page (`by`); a Slack message that cannot be delivered goes by email instead.
// Neither goes to anyone PORTAL_ONLY holds back (gate.ts). Either proves the person reads what MAIA has for them. Once per browser, since the
// session that follows lasts six months. On localhost with neither set up, the code and
// link are printed to the server log instead. The code is typed in at auth/code.
import { error, json, redirect } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { configured, sql } from '$lib/server/portal/db';
import { hash, local, randomToken, startSession } from '$lib/server/portal/session';
import { canMessage, codeBlocks, directMessage } from '$lib/server/portal/atlas';
import { isExample } from '$lib/portal/model';
import { maySignIn } from '$lib/server/portal/gate';

const MINUTES = 15;

export async function POST({ request, url }) {
	if (!configured()) error(404);
	const { email, by } = (await request.json()) as { email?: string; by?: string };
	const address = String(email ?? '').trim().toLowerCase();
	const [person] = await sql()<{ id: string; name: string }[]>`select id, name from portal.people where lower(email) = ${address}`;
	// The answer is the same whether or not the address is on the roster.
	if (!person) return json({ ok: true });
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
	// Nobody PORTAL_ONLY holds back is sent a code by either route (gate.ts).
	if (mail && !messaged && maySignIn(person.id)) {
		const sent = await fetch('https://api.resend.com/emails', {
			method: 'POST',
			headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
			body: JSON.stringify({
				from: env.PORTAL_MAIL_FROM, to: address, subject: `${code} is your MAIA portal sign-in code`,
				text: `Hi ${person.name.split(' ')[0]},\n\nYour sign-in code for the MAIA portal is ${code}.\n\nOr open this link:\n\n${link}\n\nBoth work for ${MINUTES} minutes. You will stay signed in on that browser for six months.\nIf you did not ask for this, ignore this email.`
			})
		});
		if (!sent.ok) console.error('Portal sign-in email failed', sent.status);
	} else if (!messaged && local(url)) {
		console.log(`Portal sign-in for ${address}: code ${code}, or ${link}`);
	}
	return json({ ok: true });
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
