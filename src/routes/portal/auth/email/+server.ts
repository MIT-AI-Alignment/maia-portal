// The links for a change of sign-in email (server/portal/emailChange.ts). The page at /portal/confirm-email/ first
// asks what a link is for, and `yes` comes only from its button.
import { error, json } from '@sveltejs/kit';
import { configured } from '$lib/server/portal/db';
import { confirm, lookAt } from '$lib/server/portal/emailChange';

export async function POST({ request, url }) {
	if (!configured()) error(404);
	const { token, yes } = ((await request.json().catch(() => null)) ?? {}) as { token?: unknown; yes?: unknown };
	if (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token)) error(404, 'This link has expired.');
	const found = yes === true ? await confirm(token, url.origin) : await lookAt(token);
	if (!found) error(404, 'This link has expired.');
	return json({ email: found.email, step: found.step, done: 'done' in found ? found.done : true });
}
