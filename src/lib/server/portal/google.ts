// "Sign in with Google", limited to MIT accounts. MIT's Google accounts sign in
// through Touchstone, so this is MIT single sign-on without registering an app
// with IS&T. Needs an OAuth client: GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.
import { env } from '$env/dynamic/private';

export const DOMAIN = 'mit.edu';
export const googleConfigured = () => !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
export const redirectUri = (url: URL) => `${url.origin}/portal/auth/google/callback`;

export function authUrl(url: URL, state: string) {
	const params = new URLSearchParams({
		client_id: env.GOOGLE_CLIENT_ID!, redirect_uri: redirectUri(url), response_type: 'code',
		scope: 'openid email profile', hd: DOMAIN, state, prompt: 'select_account'
	});
	return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

/** Exchanges the code Google sent back for the person's verified MIT address. */
export async function mitEmail(url: URL, code: string): Promise<string | null> {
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
	const claims = JSON.parse(new TextDecoder().decode(bytes)) as { email?: string; email_verified?: boolean; hd?: string };
	// `hd` in the request is only a hint; the claim is what proves an MIT account.
	const email = claims.email?.toLowerCase() ?? '';
	return claims.email_verified && claims.hd === DOMAIN && email.endsWith(`@${DOMAIN}`) ? email : null;
}
