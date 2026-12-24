// One change from a signed-in person: run the action against the real database
// and send back their view of the result.
import { error, json } from '@sveltejs/kit';
import { configured, sql } from '$lib/server/portal/db';
import { signedIn, viewingAs } from '$lib/server/portal/session';
import { Refused, perform } from '$lib/server/portal/act';
import { runAtlas } from '$lib/server/portal/atlas';
import { waitUntil } from '$lib/server/portal/later';
import { pushNotifications, pushPhone, pushProfile } from '$lib/server/portal/maiaPeople';
import { calendarEvent } from '$lib/server/portal/feedback';
import { showHearts } from '$lib/server/portal/hearts';
import { inSlack, updateKey } from '$lib/portal/hearts';
import { recordRoleChange } from '$lib/server/portal/roleChanges';
import { isExample, type Role } from '$lib/portal/model';
import { heldTags, newer } from '$lib/server/portal/reply';

// Changes that can make something due for someone else: Atlas runs straight after them, so a request for cover
// or a seat that opened reaches people in seconds, not at the next scheduled run. So do changes that settle what
// Atlas asked of the person themselves (the last line): their Slack messages and Home tab show it done at once.
const PROMPT = new Set(['requestCover', 'coverSession', 'answerSession', 'setAway', 'registerSection', 'requestMakeup', 'cancelMakeup', 'reviewSwitch', 'setRegister',
	'reviewMembership', 'askToJoin', 'reviewJoin', 'setProjectRole', 'setProjectParts', 'proposeProject', 'reviewProject', 'thank', 'bookMeeting', 'proposeTime', 'respondMeeting', 'runPairing',
	'logUpdate', 'savePulse', 'setProjectActive', 'leaveProject', 'submitWeeklyForm', 'giveContext', 'weighIn', 'decideMembership', 'markEvent', 'checkIn', 'toggleCheckin']);

export async function POST({ request, cookies }) {
	if (!configured()) error(404);
	const own = await signedIn(cookies);
	const as = await viewingAs(cookies, own);
	const personId = as ?? own;
	if (!personId) error(401, 'Sign in again');

	const raw = await request.text();
	if (raw.length > 100_000) error(413, 'Too long');
	const { name, args, nonce, tags } = JSON.parse(raw) as { name: string; args: unknown[]; nonce: string; tags?: unknown };
	const refused = (problem: unknown): never => {
		if (problem instanceof Refused) error(problem.status, problem.message);
		throw problem;
	};
	// A role change goes on record in MAIA People first; if it cannot be recorded, it is not made (roleChanges.ts).
	if (name === 'setRole' && Array.isArray(args)) await recordRoleChange(personId, args).catch(refused);
	// A comment on an event from a Google calendar: what the event is comes from the calendar and not from the browser.
	const about = name === 'leaveFeedback' && Array.isArray(args) ? (args[0] as { event?: { id?: unknown } } | null)?.event : undefined;
	if (about) {
		const id = String(about.id ?? '');
		const [person] = await sql()<{ role: Role }[]>`select role from portal.people where id = ${personId}`;
		args[0] = { event: (await calendarEvent(isExample(personId) ? null : person?.role ?? null, id)) ?? { id } };
	}
	const { state, changed } = await perform(personId, name, args, nonce, !!as).catch(refused);
	if (changed && PROMPT.has(name) && !isExample(personId)) waitUntil(runAtlas({ send: true }).catch(problem => console.error('Atlas run after a change failed', problem)));
	// A heart on something Atlas posted about also shows on its message.
	const on = name === 'heart' ? args[0] : name === 'heartPulse' ? updateKey(String(args[0]), String(args[1])) : undefined;
	if (changed && inSlack(on) && !isExample(personId)) waitUntil(showHearts(on).catch(problem => console.error('Hearts were not shown in Slack', problem)));
	// MAIA People holds dietary restrictions, class year and graduation year; a change made here goes there too.
	const profile = name === 'updateProfile' ? (args[0] as { dietary?: string; gradYear?: number | null; gradTerm?: 'December' | null; channelsOff?: unknown; phone?: unknown } | undefined) : undefined;
	if (changed && profile?.dietary !== undefined) waitUntil(pushProfile(personId, profile.gradYear !== undefined || profile.gradTerm !== undefined));
	// So does how they want to be notified.
	if (changed && profile?.channelsOff !== undefined) waitUntil(pushNotifications(personId));
	// And their phone number.
	if (changed && profile?.phone !== undefined) waitUntil(pushPhone(personId));
	// Only the parts this change altered go back (reply.ts), or everything to a tab from before there were parts.
	const held = heldTags(tags);
	if (!held) return json({ state });
	return new Response((await newer(state, personId, held)) ?? '{"parts":{},"tags":{}}', { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}
