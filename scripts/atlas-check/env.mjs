// The settings the server code reads. Only the Anthropic key is real.
import { generateKeyPairSync } from 'node:crypto';
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
export const env = {
	ANTHROPIC_API_KEY: process.env.MAIA_ANTHROPIC_API_KEY ?? process.env.ANTHROPIC_API_KEY,
	ATLAS_SLACK_TOKEN: 'check', PORTAL_PEOPLE_TOKEN: 'check', PORTAL_ORIGIN: 'https://portal.mitaialignment.org', ATLAS_SIGNING_SECRET: 'check',
	DRIVE_SERVICE_ACCOUNT: JSON.stringify({ client_email: 'reader@example.com', private_key: privateKey, token_uri: 'https://oauth2.googleapis.com/token' })
};
