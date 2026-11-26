import type { Database, PortalEvent, Role } from '$lib/portal/model';
import { configured, load as loadDatabase, sql } from '$lib/server/portal/db';
import { googleConfigured } from '$lib/server/portal/google';
import { devLogin, sessionPerson } from '$lib/server/portal/session';
import { runDueRounds } from '$lib/server/portal/rounds';
import { syncMemberApplications } from '$lib/server/portal/sync';
import { checkApplications } from '$lib/server/portal/pangram';
import { EMPTY, view } from '$lib/server/portal/view';
import { calendarsFor } from '$lib/server/portal/calendars';
import { slackChannels } from '$lib/server/portal/slack';
import { connected } from '$lib/server/portal/access';
import { seesChecks } from '$lib/portal/checks';

export type PortalServer = {
	state: Database;
	meId: string | null;
	google: boolean;
	/** Channel names in MAIA's Slack for the Checks page; null when the portal has no Slack connection. */
	slack: string[] | null;
	/** Whether the portal can add people to a project's Slack channel and Drive folder. */
	connected: { slack: boolean; drive: boolean };
	/** On localhost with PORTAL_DEV_LOGIN: everyone on the roster, to sign in as. */
	devPeople?: { id: string; name: string; role: Role }[];
};

/** Null when the site has no portal database: the portal then runs as a browser-only demo. */
async function portal(cookies: Parameters<typeof sessionPerson>[0], url: URL): Promise<PortalServer | null> {
	if (!configured()) return null;
	// New applications from the form are pulled in alongside, never in the way of the page:
	// a visit shows what the portal has, and the next one shows what the sync brought.
	void syncMemberApplications();
	checkApplications();
	await runDueRounds();
	const d = await loadDatabase(sql());
	const id = await sessionPerson(cookies);
	const person = d.people.find(p => p.id === id);
	return {
		state: person ? view(d, person) : EMPTY,
		meId: person?.id ?? null,
		google: googleConfigured(),
		slack: seesChecks(person) ? await slackChannels() : null,
		connected: connected(),
		devPeople: !person && devLogin(url) ? d.people.map(({ id, name, role }) => ({ id, name, role })) : undefined
	};
}

// Reads the address from the request, not `url`: a load that touches `url` is run again
// on every click, and this one sends the whole of the portal's data.
export async function load({ fetch, cookies, request }) {
	const server = await portal(cookies, new URL(request.url));
	// MAIA's Google Calendars this person may see. Unlike /events, the portal carries on
	// with its own events when a calendar cannot be reached.
	const role = server?.state.people.find(p => p.id === server.meId)?.role ?? null;
	return { ...(await calendarsFor(fetch, role)), portal: server };
}
