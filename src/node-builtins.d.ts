// The Node built-ins the server uses (portal/api/article, portal/api/local-data), typed here because the project
// does not install @types/node.
declare module 'node:dns/promises' {
	export function lookup(hostname: string, options: { all: true }): Promise<{ address: string; family: number }[]>;
}
declare module 'node:net' {
	export function isIP(input: string): 0 | 4 | 6;
}
declare module 'node:fs/promises' {
	export function readFile(path: string, encoding: 'utf8'): Promise<string>;
}
declare module 'node:crypto' {
	type Digest = { update(text: string): Digest; digest(encoding: 'hex' | 'base64url'): string };
	export function createHash(algorithm: string): Digest;
	export function createHmac(algorithm: string, key: string): Digest;
	export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean;
}
declare module 'node:buffer' {
	export const Buffer: { from(text: string, encoding: 'base64'): Uint8Array; from(bytes: Uint8Array): { toString(encoding: 'base64'): string } };
}
