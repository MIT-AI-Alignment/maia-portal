// When someone is added to a project they are added to its Slack channel and given its
// Google Drive folder. Someone who adds themselves as a viewer gets the Slack channel and may comment in the folder, not edit it. Nothing is taken away when they leave. Slack needs SLACK_BOT_TOKEN
// (a bot with channels:read, groups:read, channels:join, channels:manage, groups:write and
// users:read.email); Drive needs GOOGLE_SERVICE_ACCOUNT_EMAIL and GOOGLE_SERVICE_ACCOUNT_KEY
// for an account that can share the folder. Without them this does nothing.
import { env } from '$env/dynamic/private';
import { driveFolder } from '$lib/portal/model';
import type { Database, Person, Project } from '$lib/portal/model';

export const connected = () => ({ slack: !!env.SLACK_BOT_TOKEN, drive: !!(env.GOOGLE_SERVICE_ACCOUNT_EMAIL && env.GOOGLE_SERVICE_ACCOUNT_KEY) });

const on = (project: Project) => (project.status === 'active' ? [...project.leadIds, ...project.contributorIds] : []);
const watching = (project: Project) => (project.status === 'active' ? project.viewerIds ?? [] : []);
/** Everyone a change put on a live project, or made a viewer of it, who was neither before. A viewer gets the Slack channel and comment access to the folder. */
export function added(before: Database, after: Database): { project: Project; person: Person; viewer: boolean }[] {
	return after.projects.flatMap(project => {
		const earlier = before.projects.find(p => p.id === project.id) ?? { ...project, status: 'closed' as const };
		const was = new Set(on(earlier));
		const had = new Set([...was, ...watching(earlier)]);
		const fresh = [...on(project).filter(id => !was.has(id)).map(id => ({ id, viewer: false })), ...watching(project).filter(id => !had.has(id)).map(id => ({ id, viewer: true }))];
		return fresh.flatMap(({ id, viewer }) => {
			const person = after.people.find(p => p.id === id);
			return person?.email ? [{ project, person, viewer }] : [];
		});
	});
}

async function slack(method: string, body: Record<string, string>) {
	const response = await fetch(`https://slack.com/api/${method}`, {
		method: 'POST', headers: { authorization: `Bearer ${env.SLACK_BOT_TOKEN}`, 'content-type': 'application/x-www-form-urlencoded' },
		body: new URLSearchParams(body), signal: AbortSignal.timeout(8000)
	});
	return (await response.json()) as { ok: boolean; error?: string; user?: { id: string }; channel?: { id: string; name: string }; channels?: { id: string; name: string }[]; response_metadata?: { next_cursor?: string } };
}

/** A channel's name from its id, when the portal can reach Slack. */
export async function channelName(id: string): Promise<string> {
	if (!env.SLACK_BOT_TOKEN) return '';
	const info = await slack('conversations.info', { channel: id }).catch(() => ({ ok: false }) as { ok: boolean; channel?: { name: string } });
	return info.ok ? info.channel?.name ?? '' : '';
}

async function toSlack(channel: string, email: string) {
	const user = await slack('users.lookupByEmail', { email });
	if (!user.ok || !user.user) return console.error('Portal Slack: no account for', email, user.error);
	let id = '';
	for (let cursor = ''; !id; ) {
		const page = await slack('conversations.list', { limit: '1000', exclude_archived: 'true', types: 'public_channel,private_channel', ...(cursor ? { cursor } : {}) });
		id = page.channels?.find(item => item.name === channel)?.id ?? '';
		cursor = page.response_metadata?.next_cursor ?? '';
		if (!cursor) break;
	}
	if (!id) return console.error('Portal Slack: no channel named', channel);
	await slack('conversations.join', { channel: id }); // public channels only; harmless when already in
	const invited = await slack('conversations.invite', { channel: id, users: user.user.id });
	if (!invited.ok && invited.error !== 'already_in_channel') console.error('Portal Slack: could not add to', channel, invited.error);
}

const b64 = (bytes: ArrayBuffer | string) =>
	btoa(typeof bytes === 'string' ? bytes : String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** A short-lived Drive token for the service account, signed with its private key. */
async function driveToken(): Promise<string> {
	const pem = String(env.GOOGLE_SERVICE_ACCOUNT_KEY).replace(/\\n/g, '\n').replace(/-----[^-]+-----/g, '').replace(/\s/g, '');
	const key = await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(pem), c => c.charCodeAt(0)), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
	const now = Math.floor(Date.now() / 1000);
	const claim = `${b64(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64(JSON.stringify({ iss: env.GOOGLE_SERVICE_ACCOUNT_EMAIL, scope: 'https://www.googleapis.com/auth/drive', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 600 }))}`;
	const signed = `${claim}.${b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(claim)))}`;
	const response = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: signed }), signal: AbortSignal.timeout(8000) });
	return ((await response.json()) as { access_token?: string }).access_token ?? '';
}

async function toDrive(folderId: string, email: string, role: 'writer' | 'commenter') {
	const token = await driveToken();
	if (!token) return console.error('Portal Drive: could not sign in as the service account');
	const response = await fetch(`https://www.googleapis.com/drive/v3/files/${folderId}/permissions?supportsAllDrives=true&sendNotificationEmail=false`, {
		method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
		body: JSON.stringify({ type: 'user', role, emailAddress: email }), signal: AbortSignal.timeout(8000)
	});
	if (!response.ok) console.error('Portal Drive: could not share the folder with', email, response.status);
}

/** Give everyone a change added to a project its Slack channel and Drive folder. Failures are logged, never thrown. */
export async function grantAccess(before: Database, after: Database) {
	const { slack: hasSlack, drive: hasDrive } = connected();
	if (!hasSlack && !hasDrive) return;
	for (const { project, person, viewer } of added(before, after)) {
		const folder = driveFolder(project.facts?.drive ?? '');
		await Promise.all([
			hasSlack && project.facts?.slack ? toSlack(project.facts.slack, person.email).catch(error => console.error('Portal Slack failed', error)) : undefined,
			hasDrive && folder ? toDrive(folder, person.email, viewer ? 'commenter' : 'writer').catch(error => console.error('Portal Drive failed', error)) : undefined
		]);
	}
}
