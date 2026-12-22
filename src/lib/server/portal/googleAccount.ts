// Signs in to Google as a service account (its JSON key) and gets an access token for one scope. Used for phone
// notifications (push.ts) and for reading the shared drive (drive.ts).
const base64url = (data: string | ArrayBuffer) => {
	const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);
	return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

/** A signed JWT from a PEM private key: ES256 for Apple, RS256 for Google. Web Crypto's ECDSA signature is already
 * the raw r||s form a JWT wants. */
export async function jwt(header: object, claims: object, pem: string, alg: 'ES256' | 'RS256') {
	const text = `${base64url(JSON.stringify({ alg, ...header }))}.${base64url(JSON.stringify(claims))}`;
	const der = Uint8Array.from(atob(pem.replace(/\\n/g, '\n').replace(/-----[^-]+-----|\s/g, '')), char => char.charCodeAt(0));
	const algorithm = alg === 'ES256' ? { name: 'ECDSA', namedCurve: 'P-256' } : { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
	const key = await crypto.subtle.importKey('pkcs8', der, algorithm, false, ['sign']);
	const signature = await crypto.subtle.sign(alg === 'ES256' ? { name: 'ECDSA', hash: 'SHA-256' } : 'RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(text));
	return `${text}.${base64url(signature)}`;
}

const kept = new Map<string, { value: string; at: number; project: string }>();
/** An access token for `scope`, good for an hour; reused for 50 minutes. */
export async function googleToken(serviceAccount: string, scope: string) {
	const account = JSON.parse(serviceAccount) as { client_email: string; private_key: string; project_id: string };
	const id = `${account.client_email} ${scope}`;
	const have = kept.get(id);
	if (have && Date.now() - have.at < 50 * 60_000) return have;
	const now = Math.floor(Date.now() / 1000);
	const assertion = await jwt({ typ: 'JWT' }, { iss: account.client_email, scope, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }, account.private_key, 'RS256');
	const response = await fetch('https://oauth2.googleapis.com/token', {
		method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }), signal: AbortSignal.timeout(8000)
	});
	if (!response.ok) throw new Error(`Google token ${response.status}`);
	const { access_token } = (await response.json()) as { access_token: string };
	const token = { value: access_token, at: Date.now(), project: account.project_id };
	kept.set(id, token);
	return token;
}
