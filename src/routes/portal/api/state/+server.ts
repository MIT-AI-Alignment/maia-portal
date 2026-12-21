import { error } from '@sveltejs/kit';
import { configured, load, sql } from '$lib/server/portal/db';
import { sessionPerson } from '$lib/server/portal/session';
import { view } from '$lib/server/portal/view';
import { noteSize } from '$lib/server/portal/size';

// Open tabs ask for this every 15 seconds, naming the copy they hold (x-portal-copy). When nothing has
// changed since, the answer is an empty 204 rather than the whole data again. Nothing is kept in the
// browser's cache: the tab holds its copy in memory only.
export async function GET({ cookies, request }) {
	if (!configured()) error(404);
	const [d, id] = await Promise.all([load(sql()), sessionPerson(cookies)]);
	const me = d.people.find(p => p.id === id);
	if (!me) error(401, 'Sign in again');
	const state = view(d, me);
	const body = JSON.stringify({ state });
	const tag = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(body)))));
	const headers = { 'cache-control': 'no-store', 'x-portal-copy': tag };
	if (request.headers.get('x-portal-copy') === tag) return new Response(null, { status: 204, headers });
	noteSize('refresh', state);
	return new Response(body, { headers: { ...headers, 'content-type': 'application/json' } });
}
