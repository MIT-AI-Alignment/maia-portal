// Fetches something from a link a person gave: public addresses only, no private networks, a few seconds and a few
// megabytes at most.
import { error } from '@sveltejs/kit';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

const MAX_BYTES = 3_000_000;

function privateAddress(ip: string): boolean {
	if (isIP(ip) === 6) {
		const v6 = ip.toLowerCase();
		if (v6 === '::1' || v6 === '::' || v6.startsWith('fc') || v6.startsWith('fd') || v6.startsWith('fe80')) return true;
		const mapped = v6.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
		return mapped ? privateAddress(mapped[1]) : false;
	}
	const [a, b] = ip.split('.').map(Number);
	return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

async function safe(link: URL) {
	if (!/^https?:$/.test(link.protocol)) error(400, 'Only web links (http or https) can be read.');
	if (link.port && !['80', '443'].includes(link.port)) error(400, 'That address cannot be read.');
	const addresses = isIP(link.hostname) ? [{ address: link.hostname }] : await lookup(link.hostname, { all: true }).catch(() => []);
	if (!addresses.length) error(400, 'That site could not be found.');
	if (addresses.some((a: { address: string }) => privateAddress(a.address))) error(400, 'That address cannot be read.');
}

async function download(start: URL, accept: string, type: RegExp, wrong: string) {
	let link = start;
	for (let hop = 0; hop < 5; hop++) {
		await safe(link);
		const response = await fetch(link, {
			redirect: 'manual',
			signal: AbortSignal.timeout(8000),
			headers: { 'user-agent': 'Mozilla/5.0 (compatible; MAIA-portal-reader)', accept }
		});
		const next = response.headers.get('location');
		if (response.status >= 300 && response.status < 400 && next) {
			link = new URL(next, link);
			continue;
		}
		if (!response.ok) error(502, `The site answered ${response.status}.`);
		if (!type.test(response.headers.get('content-type') ?? 'text/html')) error(415, wrong);
		const reader = response.body!.getReader();
		const chunks: Uint8Array[] = [];
		let size = 0;
		let whole = true;
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			size += value.length;
			if (size > MAX_BYTES) {
				await reader.cancel();
				whole = false;
				break;
			}
			chunks.push(value);
		}
		const bytes = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
		chunks.reduce((at, c) => (bytes.set(c, at), at + c.length), 0);
		return { bytes, whole, url: link };
	}
	error(400, 'That link redirects too many times.');
}

/** A web page. One that is too long is cut off. */
export async function downloadPage(link: URL) {
	const { bytes, url } = await download(link, 'text/html,application/xhtml+xml', /html/i, 'That link is not a web page.');
	return { html: new TextDecoder().decode(bytes), url };
}

/** A picture. One that is too large is refused. */
export async function downloadPicture(link: URL): Promise<Uint8Array> {
	const { bytes, whole } = await download(link, 'image/png,image/jpeg', /^(image\/|application\/octet-stream)/i, 'That link is not a picture.');
	if (!whole) error(413, 'That picture is too large.');
	return bytes;
}
