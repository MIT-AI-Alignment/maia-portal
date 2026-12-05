// Push notifications to the MAIA phone app: Apple's push service (APNs) for iPhones, Firebase Cloud Messaging
// (FCM) for Android. Phones register in api/device. Each side is off until its keys are set:
//   APNs: APNS_KEY (the .p8 file's text), APNS_KEY_ID, APNS_TEAM_ID; APNS_SANDBOX=true for builds run from Xcode.
//   FCM:  FCM_SERVICE_ACCOUNT (the Firebase service account JSON).
// Sending never throws: a phone that cannot be reached is skipped, and one Apple or Google says is gone is forgotten.
import { env } from '$env/dynamic/private';
import { sql } from './db.ts';

const BUNDLE = 'org.mitaialignment.portal';

export type Push = { title: string; body: string; href?: string };

const base64url = (data: string | ArrayBuffer) => {
	const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);
	return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

/** Signs `text` with a PEM private key: ES256 for Apple, RS256 for Google. Web Crypto's ECDSA signature is
 * already the raw r||s form a JWT wants. */
async function signJwt(text: string, pem: string, alg: 'ES256' | 'RS256') {
	const der = Uint8Array.from(atob(pem.replace(/\\n/g, '\n').replace(/-----[^-]+-----|\s/g, '')), char => char.charCodeAt(0));
	const algorithm = alg === 'ES256' ? { name: 'ECDSA', namedCurve: 'P-256' } : { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
	const key = await crypto.subtle.importKey('pkcs8', der, algorithm, false, ['sign']);
	const signature = await crypto.subtle.sign(alg === 'ES256' ? { name: 'ECDSA', hash: 'SHA-256' } : 'RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(text));
	return `${text}.${base64url(signature)}`;
}

export const pushConfigured = () => apnsReady() || !!env.FCM_SERVICE_ACCOUNT;
const apnsReady = () => !!(env.APNS_KEY && env.APNS_KEY_ID && env.APNS_TEAM_ID);

/** Sends one notification to every phone of one person. Returns how many phones it reached. */
export async function pushTo(personId: string, push: Push): Promise<number> {
	if (!pushConfigured()) return 0;
	let devices: { token: string; platform: string }[] = [];
	try {
		devices = await sql()<{ token: string; platform: string }[]>`select token, platform from portal.devices where person_id = ${personId}`;
	} catch {
		return 0; // No devices table yet.
	}
	let reached = 0;
	for (const device of devices) {
		const result = device.platform === 'ios' ? await apns(device.token, push) : await fcm(device.token, push);
		if (result === 'ok') reached++;
		if (result === 'gone') await sql()`delete from portal.devices where token = ${device.token}`.catch(() => {});
	}
	return reached;
}

type Result = 'ok' | 'gone' | 'failed' | 'off';

// APNs: a token signed with the .p8 key (ES256), good for up to an hour; reused for 50 minutes.
let apnsToken: { value: string; at: number } | null = null;
async function apnsJwt() {
	if (apnsToken && Date.now() - apnsToken.at < 50 * 60_000) return apnsToken.value;
	const head = base64url(JSON.stringify({ alg: 'ES256', kid: env.APNS_KEY_ID }));
	const claims = base64url(JSON.stringify({ iss: env.APNS_TEAM_ID, iat: Math.floor(Date.now() / 1000) }));
	apnsToken = { value: await signJwt(`${head}.${claims}`, env.APNS_KEY!, 'ES256'), at: Date.now() };
	return apnsToken.value;
}

// Apple's push service speaks only HTTP/2, which fetch does not, so Node's http2 module is used. The project has
// no Node type definitions (it runs on Vercel's Node runtime), hence the loose types here.
type H2Stream = { setTimeout: (ms: number, run: () => void) => void; on: (event: string, run: (value: Record<string, unknown>) => void) => void; end: (body: string) => void };
type H2 = { connect: (host: string) => { on: (event: string, run: () => void) => void; request: (headers: Record<string, string>) => H2Stream; close: () => void } };

async function apns(token: string, push: Push): Promise<Result> {
	if (!apnsReady()) return 'off';
	const host = env.APNS_SANDBOX === 'true' ? 'https://api.sandbox.push.apple.com' : 'https://api.push.apple.com';
	let jwt: string;
	let connect: H2['connect'];
	try {
		jwt = await apnsJwt();
		({ connect } = (await import(/* @vite-ignore */ 'node:http2' as string)) as H2);
	} catch {
		return 'failed';
	}
	return new Promise(resolve => {
		const done = (result: Result) => {
			client.close();
			resolve(result);
		};
		const client = connect(host);
		client.on('error', () => done('failed'));
		const request = client.request({
			':method': 'POST', ':path': `/3/device/${token}`, authorization: `bearer ${jwt}`,
			'apns-topic': BUNDLE, 'apns-push-type': 'alert', 'apns-priority': '10', 'content-type': 'application/json'
		});
		request.setTimeout(10_000, () => done('failed'));
		let status = 0;
		request.on('response', headers => (status = Number(headers[':status'])));
		request.on('data', () => {});
		// 410: the app was removed from that phone, or its token expired.
		request.on('end', () => done(status === 200 ? 'ok' : status === 410 ? 'gone' : 'failed'));
		request.on('error', () => done('failed'));
		request.end(JSON.stringify({ aps: { alert: { title: push.title, body: push.body }, sound: 'default' }, href: push.href }));
	});
}

// FCM: an OAuth access token from the service account (RS256 assertion), good for an hour; reused for 50 minutes.
let fcmToken: { value: string; at: number; project: string } | null = null;
async function fcmAccess() {
	if (fcmToken && Date.now() - fcmToken.at < 50 * 60_000) return fcmToken;
	const account = JSON.parse(env.FCM_SERVICE_ACCOUNT!) as { client_email: string; private_key: string; project_id: string };
	const now = Math.floor(Date.now() / 1000);
	const head = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
	const claims = base64url(JSON.stringify({
		iss: account.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging',
		aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600
	}));
	const assertion = await signJwt(`${head}.${claims}`, account.private_key, 'RS256');
	const response = await fetch('https://oauth2.googleapis.com/token', {
		method: 'POST',
		body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion })
	});
	if (!response.ok) throw new Error(`FCM token ${response.status}`);
	const { access_token } = (await response.json()) as { access_token: string };
	fcmToken = { value: access_token, at: Date.now(), project: account.project_id };
	return fcmToken;
}

async function fcm(token: string, push: Push): Promise<Result> {
	if (!env.FCM_SERVICE_ACCOUNT) return 'off';
	try {
		const access = await fcmAccess();
		const response = await fetch(`https://fcm.googleapis.com/v1/projects/${access.project}/messages:send`, {
			method: 'POST',
			headers: { authorization: `Bearer ${access.value}`, 'content-type': 'application/json' },
			body: JSON.stringify({
				message: { token, notification: { title: push.title, body: push.body }, data: push.href ? { href: push.href } : {}, android: { priority: 'high' } }
			})
		});
		if (response.ok) return 'ok';
		// UNREGISTERED (404) or an invalid token (400 INVALID_ARGUMENT naming the token): the app is gone from that phone.
		if (response.status === 404) return 'gone';
		return 'failed';
	} catch {
		return 'failed';
	}
}
