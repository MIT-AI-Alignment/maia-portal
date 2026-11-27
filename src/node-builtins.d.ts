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
