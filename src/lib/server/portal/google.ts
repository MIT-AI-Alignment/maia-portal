// "Sign in with Google". Takes the address Google vouches for and signs in the person on the roster with that
// address, the same match as a sign-in code (auth/link), behind the same gate (gate.ts). Google vouches for an
// address only where it hosts the mail: a Google Workspace account (MIT, mitaialignment.org and others, where
// the token's `hd` claim names the address's domain) or a Gmail address. A Google account made with any other
// address is refused, since Google never checked that the person still reads mail there.
// Needs an OAuth client: GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET. A plain redirect flow, so an app that wraps
// the portal can run it in the system browser (Google refuses sign-in inside embedded web views).
import { env } from '$env/dynamic/private';

export const googleConfigured = () => !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
export const redirectUri = (url: URL) => `${url.origin}/portal/auth/google/callback`;

export function authUrl(url: URL, state: string) {
	const params = new URLSearchParams({
		client_id: env.GOOGLE_CLIENT_ID!, redirect_uri: redirectUri(url), response_type: 'code',
		scope: 'openid email', state, prompt: 'select_account'
	});
	return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

type Claims = { email?: string; email_verified?: boolean; hd?: string };

/** The address Google is authoritative for in these claims, or null. */
export function vouchedEmail(claims: Claims): string | null {
	const email = claims.email?.trim().toLowerCase() ?? '';
	const domain = email.split('@')[1] ?? '';
	if (!claims.email_verified || !domain) return null;
	if (claims.hd && claims.hd.toLowerCase() === domain) return email;
	if (!claims.hd && domain === 'gmail.com') return email;
	return null;
}

/** Exchanges the code Google sent back for the address it vouches for, or null. */
export async function googleEmail(url: URL, code: string): Promise<string | null> {
	const response = await fetch('https://oauth2.googleapis.com/token', {
		method: 'POST',
		body: new URLSearchParams({
			code, client_id: env.GOOGLE_CLIENT_ID!, client_secret: env.GOOGLE_CLIENT_SECRET!,
			redirect_uri: redirectUri(url), grant_type: 'authorization_code'
		})
	});
	if (!response.ok) return null;
	// The token comes straight from Google over TLS, so its claims can be read without checking the signature.
	const { id_token } = (await response.json()) as { id_token?: string };
	const payload = (id_token?.split('.')[1] ?? '').replace(/-/g, '+').replace(/_/g, '/');
	if (!payload) return null;
	const bytes = Uint8Array.from(atob(payload.padEnd(Math.ceil(payload.length / 4) * 4, '=')), char => char.charCodeAt(0));
	const claims = JSON.parse(new TextDecoder().decode(bytes)) as Claims & { aud?: string };
	if (claims.aud !== env.GOOGLE_CLIENT_ID) return null;
	return vouchedEmail(claims);
}
