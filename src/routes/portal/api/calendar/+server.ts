// Fetches a calendar by its iCal address for someone filling in when they can meet, because a
// browser cannot fetch it itself. Signed-in people only; only the calendar hosts listed here;
// the calendar is passed straight back and nothing about it is kept or logged.
import { error, text } from '@sveltejs/kit';
import { configured } from '$lib/server/portal/db';
import { sessionPerson } from '$lib/server/portal/session';

const HOSTS = [/^calendar\.google\.com$/, /^outlook\.(office365|office|live)\.com$/, /^p\d+-caldav\.icloud\.com$/];
const LIMIT = 5 * 1024 * 1024;

export async function POST({ request, cookies }) {
	if (!configured() || !(await sessionPerson(cookies))) error(401);
	const { address } = (await request.json().catch(() => ({}))) as { address?: string };
	let url: URL;
	try {
		url = new URL(String(address ?? '').trim().replace(/^webcal:/i, 'https:'));
	} catch {
		error(400, 'That is not a calendar address.');
	}
	if (url.protocol !== 'https:' || !HOSTS.some(host => host.test(url.hostname))) error(400, 'Use the iCal address of a Google, Outlook or iCloud calendar.');
	const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(8000) }).catch(() => null);
	if (!response?.ok) error(502, 'That calendar could not be read.');
	const body = await response.text();
	if (body.length > LIMIT || !body.includes('BEGIN:VCALENDAR')) error(400, 'That address did not give a calendar.');
	return text(body, { headers: { 'cache-control': 'no-store' } });
}
