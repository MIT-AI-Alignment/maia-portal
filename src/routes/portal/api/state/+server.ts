import { error, json } from '@sveltejs/kit';
import { configured, load, sql } from '$lib/server/portal/db';
import { signedIn, viewingAs } from '$lib/server/portal/session';
import { view } from '$lib/server/portal/view';
import { heldTags, newer } from '$lib/server/portal/reply';

// Open tabs ask for this every 15 seconds, naming the parts they hold (x-portal-tags), and are sent only the
// parts that differ, or an empty 204 when none do. Nothing is kept in the browser's cache: the tab holds its
// copy in memory only.
export async function GET({ cookies, request }) {
	if (!configured()) error(404);
	const [d, own] = await Promise.all([load(sql()), signedIn(cookies)]);
	const as = await viewingAs(cookies, own);
	const id = as ?? own;
	const me = d.people.find(p => p.id === id);
	if (!me) error(401, 'Sign in again');
	const state = view(d, me, !!as);
	const headers = { 'cache-control': 'no-store' };
	const held = heldTags(request.headers.get('x-portal-tags'));
	if (!held) return json({ state }, { headers });
	const body = await newer(state, me.id, held);
	return body ? new Response(body, { headers: { ...headers, 'content-type': 'application/json' } }) : new Response(null, { status: 204, headers });
}
