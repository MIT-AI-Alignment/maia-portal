// What a server which has just started begins from, so that whoever opens the portal first does not wait for it to
// read everything: the portal's tables (held.ts), and the calendars and Slack channels last read (`sharedNote`).
// Kept in Vercel's Runtime Cache: shared by the servers of one region, kept across deployments, separate for
// production and previews. It holds real people's data, so it is encrypted with a key made from the database's address, which
// only the server has. A copy that is missing, late or unreadable is no copy: the tables are read in full.
import { Buffer } from 'node:buffer';
import { getCache } from '@vercel/functions';
import type { Copies } from './held.ts';
import { onVercel, waitUntil } from './later.ts';

/** Entries may be 2 MB at most. */
const PIECE = 1_500_000;
const WEEK = 7 * 24 * 60 * 60;
/** How long a new server waits for the copy before reading the tables instead, in milliseconds. */
const PATIENCE = 2000;

type Cache = { get(key: string): Promise<unknown>; set(key: string, value: unknown, options?: { ttl?: number }): Promise<void> };
type Bytes = Uint8Array<ArrayBuffer>;

const through = async (bytes: Bytes, stream: CompressionStream | DecompressionStream): Promise<Bytes> =>
	new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

/** Values kept encrypted under a name. */
function vault(secret: string, cache: Cache) {
	const digest = crypto.subtle.digest('SHA-256', new TextEncoder().encode(`portal tables ${secret}`));
	const key = digest.then(raw => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']));

	async function open(name: string): Promise<unknown> {
		const first = (await cache.get(`${name}/0`)) as { pieces: number; text: string } | null | undefined;
		if (!first?.text) return;
		const rest = await Promise.all(Array.from({ length: first.pieces - 1 }, (_, index) => cache.get(`${name}/${index + 1}`)));
		const sealed = Uint8Array.from(Buffer.from([first.text, ...rest].join(''), 'base64'));
		// Pieces of two different copies, or a copy of another table, do not open.
		const packed = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: sealed.slice(0, 12), additionalData: new TextEncoder().encode(name) }, await key, sealed.slice(12));
		return JSON.parse(new TextDecoder().decode(await through(new Uint8Array(packed), new DecompressionStream('gzip'))));
	}

	async function save(name: string, value: unknown): Promise<void> {
		const packed = await through(new Uint8Array(new TextEncoder().encode(JSON.stringify(value))), new CompressionStream('gzip'));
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
		async get(name: string): Promise<unknown> {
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
		set(name: string, value: unknown) {
			waitUntil(save(name, value).catch(problem => console.error(`The shared copy of ${name} could not be saved`, problem instanceof Error ? problem.name : 'unknown')));
		}
	};
}

/** The tables, for `reader` in held.ts. */
export function sharedCopies(secret: string, cache: Cache = getCache({ namespace: 'portal-tables-2' })): Copies {
	const kept = vault(secret, cache);
	return {
		async get(name) {
			const found = (await kept.get(name)) as { stamp: string; rows: [string, number, string][] } | undefined;
			return found && { stamp: found.stamp, rows: new Map(found.rows.map(([hash, seq, json]) => [hash, { seq, json }])) };
		},
		set: (name, { stamp, rows }) => kept.set(name, { stamp, rows: [...rows].map(([hash, { seq, json }]) => [hash, seq, json]) })
	};
}

let notes: ReturnType<typeof vault> | undefined;
const noted = () => (onVercel() && process.env.PORTAL_DATABASE_URL ? (notes ??= vault(process.env.PORTAL_DATABASE_URL, getCache({ namespace: 'portal-notes' }))) : undefined);
/** Something read from elsewhere that a server noted for the others, and when; undefined when there is none under an hour old. */
export async function sharedNote<T>(name: string): Promise<{ at: number; value: T } | undefined> {
	const found = (await noted()?.get(name)) as { at: number; value: T } | undefined;
	return found && Date.now() - found.at < 60 * 60_000 ? found : undefined;
}
export const shareNote = (name: string, at: number, value: unknown) => noted()?.set(name, { at, value });
