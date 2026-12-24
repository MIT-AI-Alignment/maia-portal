// The copy of the portal's tables that a server which has just started begins from (held.ts), kept in Vercel's
// Runtime Cache: shared by the servers of one region, kept across deployments, separate for production and
// previews. It holds real people's data, so it is encrypted with a key made from the database's address, which
// only the server has. A copy that is missing, late or unreadable is no copy: the tables are read in full.
import { Buffer } from 'node:buffer';
import { getCache } from '@vercel/functions';
import type { Copies, Rows } from './held.ts';
import { waitUntil } from './later.ts';

/** Entries may be 2 MB at most. */
const PIECE = 1_500_000;
const WEEK = 7 * 24 * 60 * 60;
/** How long a new server waits for the copy before reading the tables instead, in milliseconds. */
const PATIENCE = 2000;

type Cache = { get(key: string): Promise<unknown>; set(key: string, value: unknown, options?: { ttl?: number }): Promise<void> };
type Bytes = Uint8Array<ArrayBuffer>;

const through = async (bytes: Bytes, stream: CompressionStream | DecompressionStream): Promise<Bytes> =>
	new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

export function sharedCopies(secret: string, cache: Cache = getCache({ namespace: 'portal-tables' })): Copies {
	const digest = crypto.subtle.digest('SHA-256', new TextEncoder().encode(`portal tables ${secret}`));
	const key = digest.then(raw => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']));

	async function open(name: string): Promise<Rows | undefined> {
		const first = (await cache.get(`${name}/0`)) as { pieces: number; text: string } | null | undefined;
		if (!first?.text) return;
		const rest = await Promise.all(Array.from({ length: first.pieces - 1 }, (_, index) => cache.get(`${name}/${index + 1}`)));
		const sealed = Uint8Array.from(Buffer.from([first.text, ...rest].join(''), 'base64'));
		// Pieces of two different copies, or a copy of another table, do not open.
		const packed = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: sealed.slice(0, 12), additionalData: new TextEncoder().encode(name) }, await key, sealed.slice(12));
		const list = JSON.parse(new TextDecoder().decode(await through(new Uint8Array(packed), new DecompressionStream('gzip')))) as [string, number, string][];
		return new Map(list.map(([hash, seq, json]) => [hash, { seq, json }]));
	}

	async function save(name: string, rows: Rows): Promise<void> {
		const list = [...rows].map(([hash, { seq, json }]) => [hash, seq, json]);
		const packed = await through(new Uint8Array(new TextEncoder().encode(JSON.stringify(list))), new CompressionStream('gzip'));
		const iv = crypto.getRandomValues(new Uint8Array(12));
		const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(name) }, await key, packed);
		const whole = new Uint8Array(12 + sealed.byteLength);
		whole.set(iv);
		whole.set(new Uint8Array(sealed), 12);
		const text = Buffer.from(whole).toString('base64');
		const pieces = Math.ceil(text.length / PIECE);
		for (let at = pieces - 1; at >= 0; at--) {
			const piece = text.slice(at * PIECE, (at + 1) * PIECE);
			await cache.set(`${name}/${at}`, at ? piece : { pieces, text: piece }, { ttl: WEEK });
		}
	}

	return {
		async get(name) {
			let timer: ReturnType<typeof setTimeout> | undefined;
			const late = new Promise<undefined>(resolve => (timer = setTimeout(resolve, PATIENCE)));
			try {
				return await Promise.race([open(name), late]);
			} catch (problem) {
				console.error(`The shared copy of ${name} could not be read`, problem instanceof Error ? problem.name : 'unknown');
			} finally {
				clearTimeout(timer);
			}
		},
		set(name, rows) {
			waitUntil(save(name, rows).catch(problem => console.error(`The shared copy of ${name} could not be saved`, problem instanceof Error ? problem.name : 'unknown')));
		}
	};
}
