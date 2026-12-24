import type { Database, PortalEvent, Role } from '$lib/portal/model';
import { configured, load as loadDatabase, sql } from '$lib/server/portal/db';
import { googleConfigured } from '$lib/server/portal/google';
import { devLogin, maySwitch, mayViewAnyone, sessionPerson, signedIn, viewingAs } from '$lib/server/portal/session';
import { runDueRounds } from '$lib/server/portal/rounds';
import { syncMemberApplications } from '$lib/server/portal/sync';
import { pullDietary } from '$lib/server/portal/maiaPeople';
import { syncPhotos } from '$lib/server/portal/photos';
import { EMPTY, view } from '$lib/server/portal/view';
import { opening } from '$lib/server/portal/reply';
import type { Tags } from '$lib/portal/parts';
import { calendarsFor } from '$lib/server/portal/calendars';
import { slackChannels } from '$lib/server/portal/slack';
import { lumaConnected } from '$lib/server/portal/luma';
import { connected } from '$lib/server/portal/access';
import { seesChecks } from '$lib/portal/checks';
import { isExample } from '$lib/portal/model';
import { personKey } from '$lib/portal/qr';
import { env } from '$env/dynamic/private';
import { waitUntil } from '$lib/server/portal/later';
import { asksByPerson, canMessage } from '$lib/server/portal/atlas';
import { promptness, type Promptness } from '$lib/portal/promptness';
import { timeliness } from '$lib/portal/timeliness';
import { world } from '$lib/server/portal/worlds';
import { lastSeen, markSeen } from '$lib/server/portal/seen';
import { shareFolders } from '$lib/server/portal/driveShares';
import { can } from '$lib/portal/model';

export type PortalServer = {
	state: Database;
	/** Names the version of each part of `state`, for asking later only for what changed (lib/portal/parts.ts). */
	tags: Tags;
	meId: string | null;
	google: boolean;
	/** Where a sign-in code is sent: 'email', 'Slack', 'email and Slack', or '' when neither is set up. */
	codeBy: string;
	/** Channel names in MAIA's Slack for the Checks page; null when the portal has no Slack connection. */
	slack: string[] | null;
	/** Whether the portal can add people to a project's Slack channel. */
	connected: { slack: boolean };
	/** Whether the portal makes a Luma event for each member meeting (server/portal/luma.ts). */
	luma: boolean;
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
	/** For exec: how promptly each person answers Atlas and arrives to AISF sessions, by person id. */
	promptness?: Record<string, Promptness>;
	/** On localhost with PORTAL_DEV_LOGIN: everyone on the roster, to sign in as. */
	devPeople?: { id: string; name: string; role: Role }[];
};

/** Everyone Atlas has asked something of or who has checked in to an AISF session, example accounts aside. */
async function everyonesPromptness(d: Database): Promise<Record<string, Promptness>> {
	const asks = await asksByPerson();
	const checkIns = timeliness(world(d, false));
	return Object.fromEntries([...new Set([...asks.keys(), ...checkIns.keys()])].filter(id => !isExample(id)).map(id => [id, promptness(asks.get(id) ?? [], checkIns.get(id))]));
}

/** Null when the site has no portal database: the portal then runs as a browser-only demo. */
async function portal(cookies: Parameters<typeof sessionPerson>[0], url: URL): Promise<PortalServer | null> {
	if (!configured()) return null;
	const started = Date.now();
	// Everything the page needs is asked for at once, not one after another: each is a round trip to the database.
	const [d, own] = await Promise.all([loadDatabase(sql()), signedIn(cookies)]);
	const [as, viewAs, viewAsAnyone] = await Promise.all([viewingAs(cookies, own), maySwitch(own), mayViewAnyone(own)]);
	const id = as ?? own;
	const person = d.people.find(p => p.id === id);
	// The person themselves is on the portal, whichever account they are looking through.
	const self = d.people.find(p => p.id === own);
	if (self) {
		waitUntil(markSeen(self.id).catch(error => console.error('Could not note a visit', error)));
		// An organizer is given MAIA's project and photo folders in Drive the first time they are here.
		waitUntil(shareFolders(self).catch(error => console.error('Could not share the Drive folders', error)));
	}
	const execHere = !!person && !isExample(person.id) && can(person.role, 'approvals');
	const [slack, qrKey, seen, prompt] = await Promise.all([
		// MAIA's real Slack channels are not for example accounts.
		seesChecks(person) && !isExample(person?.id) ? slackChannels() : null,
		person && env.PORTAL_QR_SECRET ? personKey(env.PORTAL_QR_SECRET, person.id) : null,
		execHere ? lastSeen() : undefined,
		execHere ? everyonesPromptness(d) : undefined
	]);
	const took = Date.now() - started;
	if (took > 800) console.log(`Portal data took ${took} ms`);
	// New applications from the form, dietary needs, photos and the weekly rounds are brought in once the page has
	// what it needs, so they never queue ahead of it for the database. A visit shows what the portal has, and the
	// next one (or the 15-second refresh, store.ts) shows what they brought. waitUntil keeps the function alive
	// on Vercel until they are done; elsewhere it changes nothing.
	waitUntil(syncMemberApplications() ?? Promise.resolve());
	waitUntil(pullDietary() ?? Promise.resolve());
	waitUntil(syncPhotos() ?? Promise.resolve());
	waitUntil(runDueRounds());
	const { state, tags } = person ? await opening(view(d, person, !!as), person.id) : { state: EMPTY, tags: {} };
	return {
		state,
		tags,
		meId: person?.id ?? null,
		google: googleConfigured(),
		codeBy: [env.RESEND_API_KEY && env.PORTAL_MAIL_FROM ? 'email' : '', canMessage() ? 'Slack' : ''].filter(Boolean).join(' and '),
		slack,
		connected: connected(),
		luma: lumaConnected() && !isExample(person?.id),
		qrKey,
		viewingAs: as,
		readOnly: !!as && !isExample(as),
		viewAs: !as && viewAs,
		viewAsAnyone: !as && viewAsAnyone,
		lastSeen: seen,
		promptness: prompt,
		devPeople: !person && devLogin(url) ? d.people.filter(p => !isExample(p.id)).map(({ id, name, role }) => ({ id, name, role })) : undefined
	};
}

// Reads the address from the request, not `url`: a load that touches `url` is run again
// on every click, and this one sends the whole of the portal's data.
export async function load({ fetch, cookies, request }) {
	const server = await portal(cookies, new URL(request.url));
	// MAIA's Google Calendars this person may see. The portal carries on
	// with its own events when a calendar cannot be reached.
	// Example accounts get the public calendar only: the private ones hold real plans.
	const role = isExample(server?.meId ?? undefined) ? null : server?.state.people.find(p => p.id === server.meId)?.role ?? null;
	return { ...(await calendarsFor(fetch, role)), portal: server };
}
