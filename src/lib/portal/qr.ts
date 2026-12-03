// Personal check-in codes. Each person's QR code changes every two minutes, like a sign-in app's
// six-digit code, so a screenshot passed to a friend stops working within a few minutes.
//
// The server keeps one secret (PORTAL_QR_SECRET). Each person is sent only their own key,
// derived from it, which is enough to draw their code but not anyone else's; a phone app can
// keep that key and show the code offline. The server, which has the secret, reads any code.
//
// A code reads MAIA1:<person id>:<time step>:<signature>.

export const STEP_MS = 120_000;
/** Steps either side of now that still count, for a phone clock that is a little off. */
const SLACK = 1;
const PREFIX = 'MAIA1';

const hex = (bytes: ArrayBuffer) => Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
async function hmac(key: string, message: string): Promise<string> {
	const encoder = new TextEncoder();
	const imported = await crypto.subtle.importKey('raw', encoder.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
	return hex(await crypto.subtle.sign('HMAC', imported, encoder.encode(message)));
}

/** One person's key, from the server's secret. */
export const personKey = (secret: string, personId: string) => hmac(secret, `checkin:${personId}`);

export const stepAt = (at: number) => Math.floor(at / STEP_MS);

/** What the person's QR code says right now. */
export async function codeFor(key: string, personId: string, at = Date.now()): Promise<string> {
	const step = stepAt(at);
	return `${PREFIX}:${personId}:${step}:${(await hmac(key, `${personId}:${step}`)).slice(0, 20)}`;
}

/** The person a scanned code belongs to, or null when it is not a current MAIA code. */
export async function readCode(secret: string, scanned: string, at = Date.now()): Promise<string | null> {
	const parts = scanned.trim().split(':');
	if (parts.length !== 4 || parts[0] !== PREFIX) return null;
	const [, personId, stepText] = parts;
	const step = Number(stepText);
	if (!personId || !Number.isInteger(step) || Math.abs(step - stepAt(at)) > SLACK) return null;
	const expected = await codeFor(await personKey(secret, personId), personId, step * STEP_MS);
	return expected === scanned.trim() ? personId : null;
}

/** The browser-only demo has no server, so its codes use a fixed secret. */
export const DEMO_SECRET = 'maia-portal-demo';
