// Real MAIA data for trying the demo on your own machine: tmp/slack-portal.json, gathered from
// the MAIA Slack and kept out of git (tmp/ is ignored). Served only on localhost and only when
// there is no portal database, so it never reaches a deployment. See lib/portal/localData.ts.
import { error, json } from '@sveltejs/kit';
import { readFile } from 'node:fs/promises';
import { configured } from '$lib/server/portal/db';
import { local } from '$lib/server/portal/session';

export async function GET({ url }) {
	if (configured() || !local(url)) error(404);
	try {
		return json(JSON.parse(await readFile('tmp/slack-portal.json', 'utf8')));
	} catch {
		error(404, 'No local data. tmp/slack-portal.json is missing or unreadable.');
	}
}
