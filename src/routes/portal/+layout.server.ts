import type { Database, PortalEvent, Role } from '$lib/portal/model';
import { configured, load as loadDatabase, sql } from '$lib/server/portal/db';
import { googleConfigured } from '$lib/server/portal/google';
import { devLogin, maySwitch, mayViewAnyone, sessionPerson, signedIn, viewingAs } from '$lib/server/portal/session';
import { runDueRounds } from '$lib/server/portal/rounds';
import { syncMemberApplications } from '$lib/server/portal/sync';
import { pullDietary } from '$lib/server/portal/maiaPeople';
import { checkApplications } from '$lib/server/portal/pangram';
import { syncPhotos } from '$lib/server/portal/photos';
import { EMPTY, view } from '$lib/server/portal/view';
import { calendarsFor } from '$lib/server/portal/calendars';
import { slackChannels } from '$lib/server/portal/slack';
import { connected } from '$lib/server/portal/access';
import { seesChecks } from '$lib/portal/checks';
import { isExample } from '$lib/portal/model';
import { personKey } from '$lib/portal/qr';
import { env } from '$env/dynamic/private';
import { waitUntil } from '$lib/server/portal/later';
import { asksOf, canMessage } from '$lib/server/portal/atlas';
import type { Ask } from '$lib/portal/responsiveness';
import { timeliness, type Timeliness } from '$lib/portal/timeliness';
import { world } from '$lib/server/portal/worlds';
import { lastSeen, markSeen } from '$lib/server/portal/seen';
import { can } from '$lib/portal/model';

export type PortalServer = {
	state: Database;
	meId: string | null;
	google: boolean;
	/** Where a sign-in code is sent: 'email', 'Slack', 'email and Slack', or '' when neither is set up. */
	codeBy: string;
	/** Whether Atlas is sending reminders on Slack. */
	reminders: boolean;
	/** Channel names in MAIA's Slack for the Checks page; null when the portal has no Slack connection. */
	slack: string[] | null;
	/** Whether the portal can add people to a project's Slack channel and Drive folder. */
	connected: { slack: boolean; drive: boolean };
	/** What Atlas asked this person and when they did it, for the responsiveness on their Account page. */
	asks: Ask[];
	/** How on time this person is to AISF sessions, from their check-in times against everyone's (timeliness.ts). */
	timeliness: Timeliness | null;
	/** This person's check-in key, for drawing their QR code (qr.ts); null when QR check-in is not set up. */
	qrKey: string | null;
	/** Set while an exec looks through another account (Admin > View as): that account's id. */
	viewingAs: string | null;
	/** Whether that account is a real person's: David only, and nothing can be changed (hooks.server.ts). */
	readOnly: boolean;
	/** Whether this person may use View as: exec, signed in as themselves. */
	viewAs: boolean;
	/** Whether View as also offers every real person: David only. */
	viewAsAnyone: boolean;
	/** For exec: when each person last opened the portal while signed in, by person id. */
	lastSeen?: Record<string, string>;
	/** On localhost with PORTAL_DEV_LOGIN: everyone on the roster, to sign in as. */
	devPeople?: { id: string; name: string; role: Role }[];
};

/** Null when the site has no portal database: the portal then runs as a browser-only demo. */
async function portal(cookies: Parameters<typeof sessionPerson>[0], url: URL): Promise<PortalServer | null> {
	if (!configured()) return null;
	// New applications from the form are pulled in alongside, never in the way of the page:
	// a visit shows what the portal has, and the next one shows what the sync brought.
	// waitUntil keeps the function alive on Vercel until the sync is done; elsewhere it changes nothing.
	waitUntil(syncMemberApplications() ?? Promise.resolve());
	waitUntil(pullDietary() ?? Promise.resolve());
	checkApplications();
	waitUntil(syncPhotos() ?? Promise.resolve());
	await runDueRounds();
	const d = await loadDatabase(sql());
	const own = await signedIn(cookies);
	const as = await viewingAs(cookies, own);
	const id = as ?? own;
	const person = d.people.find(p => p.id === id);
	// The person themselves is on the portal, whichever account they are looking through.
	if (own && d.people.some(p => p.id === own)) await markSeen(own);
	return {
		state: person ? view(d, person) : EMPTY,
		meId: person?.id ?? null,
		google: googleConfigured(),
		codeBy: [env.RESEND_API_KEY && env.PORTAL_MAIL_FROM ? 'email' : '', canMessage() ? 'Slack' : ''].filter(Boolean).join(' and '),
		reminders: env.ATLAS_SEND === 'true' && canMessage(),
		// MAIA's real Slack channels are not for example accounts.
		slack: seesChecks(person) && !isExample(person?.id) ? await slackChannels() : null,
		connected: connected(),
		asks: person && !isExample(person.id) ? await asksOf(person.id) : [],
		timeliness: person ? timeliness(world(d, isExample(person.id))).get(person.id) ?? null : null,
		qrKey: person && env.PORTAL_QR_SECRET ? await personKey(env.PORTAL_QR_SECRET, person.id) : null,
		viewingAs: as,
		readOnly: !!as && !isExample(as),
		viewAs: !as && (await maySwitch(own)),
		viewAsAnyone: !as && (await mayViewAnyone(own)),
		lastSeen: person && !isExample(person.id) && can(person.role, 'approvals') ? await lastSeen() : undefined,
		devPeople: !person && devLogin(url) ? d.people.filter(p => !isExample(p.id)).map(({ id, name, role }) => ({ id, name, role })) : undefined
	};
}

// Reads the address from the request, not `url`: a load that touches `url` is run again
// on every click, and this one sends the whole of the portal's data.
export async function load({ fetch, cookies, request }) {
	const server = await portal(cookies, new URL(request.url));
	// MAIA's Google Calendars this person may see. Unlike /events, the portal carries on
	// with its own events when a calendar cannot be reached.
	// Example accounts get the public calendar only: the private ones hold real plans.
	const role = isExample(server?.meId ?? undefined) ? null : server?.state.people.find(p => p.id === server.meId)?.role ?? null;
	return { ...(await calendarsFor(fetch, role)), portal: server };
}
