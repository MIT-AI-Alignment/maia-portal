// Reading an article for a new forum post: given a link, fetch the page and send back its
// title, site, author, date and the paragraphs of its main text, so the post form can fill itself in.
// Signed-in people only (or anyone on localhost in the demo), public addresses only, no
// private networks, a few seconds and a few megabytes at most.
import { error, json } from '@sveltejs/kit';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { configured } from '$lib/server/portal/db';
import { local, sessionPerson } from '$lib/server/portal/session';
import { articleDate } from '$lib/portal/articleDate';

const MAX_BYTES = 3_000_000;
const MAX_TEXT = 50_000;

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

async function download(start: URL) {
	let link = start;
	for (let hop = 0; hop < 5; hop++) {
		await safe(link);
		const response = await fetch(link, {
			redirect: 'manual',
			signal: AbortSignal.timeout(8000),
			headers: { 'user-agent': 'Mozilla/5.0 (compatible; MAIA-portal-reader)', accept: 'text/html,application/xhtml+xml' }
		});
		const next = response.headers.get('location');
		if (response.status >= 300 && response.status < 400 && next) {
			link = new URL(next, link);
			continue;
		}
		if (!response.ok) error(502, `The site answered ${response.status}.`);
		if (!/html/i.test(response.headers.get('content-type') ?? 'text/html')) error(415, 'That link is not a web page.');
		const reader = response.body!.getReader();
		const chunks: Uint8Array[] = [];
		let size = 0;
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			size += value.length;
			if (size > MAX_BYTES) {
				await reader.cancel();
				break;
			}
			chunks.push(value);
		}
		const bytes = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
		chunks.reduce((at, c) => (bytes.set(c, at), at + c.length), 0);
		return { html: new TextDecoder().decode(bytes), url: link };
	}
	error(400, 'That link redirects too many times.');
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“' };
const decode = (s: string) =>
	s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) =>
		e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENTITIES[e.toLowerCase()] ?? m
	);
const clean = (s: string) => decode(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').replace(/\s+([,.;:!?)\]])/g, '$1').replace(/([(\[])\s+/g, '$1').trim();

function meta(html: string, ...names: string[]) {
	for (const name of names) {
		const tag = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${name}["'][^>]*>`, 'i'))?.[0];
		const content = tag?.match(/content=["']([^"']*)["']/i)?.[1];
		if (content?.trim()) return clean(content);
	}
	return '';
}

function paragraphs(html: string) {
	let body = html
		.replace(/<!--[\s\S]*?-->/g, '')
		.replace(/<(script|style|noscript|svg|template|iframe|form|button|nav|header|footer|aside|figure|table|sup)\b[\s\S]*?<\/\1>/gi, '');
	// The article itself when the page marks it; otherwise the main part; otherwise everything.
	const article = body.match(/<article\b[\s\S]*<\/article>/i)?.[0] ?? body.match(/<main\b[\s\S]*<\/main>/i)?.[0];
	if (article) body = article;
	const out: string[] = [];
	let total = 0;
	for (const m of body.matchAll(/<(p|h2|h3|li|blockquote)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
		const text = clean(m[2]);
		const heading = /^h/i.test(m[1]);
		const short = heading ? text.length < 3 : text.length < (/^li$/i.test(m[1]) ? 60 : 40);
		if (!text || short || out[out.length - 1] === text) continue;
		out.push(text);
		total += text.length;
		if (total > MAX_TEXT) break;
	}
	return out;
}

export async function GET({ url, cookies }) {
	if (configured()) {
		if (!(await sessionPerson(cookies))) error(401, 'Sign in again');
	} else if (!local(url)) error(404);
	const raw = url.searchParams.get('url')?.trim();
	if (!raw) error(400, 'Paste a link.');
	let link: URL;
	try {
		link = new URL(raw);
	} catch {
		error(400, 'That does not look like a link.');
	}
	const page = await download(link);
	const html = page.html;
	const published = articleDate(html, page.url.href);
	// Home's feed asks only for the date, for posts from before they kept it.
	if (url.searchParams.has('date')) return json({ published }, { headers: { 'cache-control': 'private, max-age=86400' } });
	const title = meta(html, 'og:title', 'twitter:title') || clean(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '');
	return json({
		url: page.url.href,
		published,
		title: title.slice(0, 200),
		site: meta(html, 'og:site_name') || page.url.hostname.replace(/^www\./, ''),
		author: meta(html, 'author', 'article:author', 'parsely-author', 'twitter:creator'),
		description: meta(html, 'og:description', 'description', 'twitter:description'),
		paragraphs: paragraphs(html)
	});
}
