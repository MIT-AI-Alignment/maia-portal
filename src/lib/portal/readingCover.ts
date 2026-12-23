// The square picture on a member meeting's Luma page: the first reading's own picture with its title below, or the
// title alone when it has none. server/portal/cover.ts fetches the picture and draws this.
import { safe } from './atlasGraphic.ts';
import { CURRENT } from './design.ts';

const SIDE = 1080;
const PAD = 72;
const PICTURE = 567; // the 1.91 to 1 shape most sites make theirs in

function lines(text: string, wide: number, most: number): string[] {
	const out = [''];
	for (const word of text.trim().split(/\s+/)) {
		const line = `${out[out.length - 1]} ${word}`.trim();
		if (line.length <= wide || !out[out.length - 1]) out[out.length - 1] = line;
		else out.push(word);
	}
	const kept = out.slice(0, most).map(line => (line.length > wide ? `${line.slice(0, wide - 1)}…` : line));
	if (out.length > most) kept[most - 1] = `${kept[most - 1].slice(0, wide - 1).replace(/[\s,.:;…]+$/, '')}…`;
	return kept;
}

/** The address of a page's own picture. arXiv's is its logo on every paper, so it has none. */
export function pagePicture(html: string, page: URL): URL | undefined {
	if (/(^|\.)arxiv\.org$/.test(page.hostname)) return;
	for (const name of ['og:image:secure_url', 'og:image', 'twitter:image']) {
		const tag = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${name}["'][^>]*>`, 'i'))?.[0];
		const content = tag?.match(/content=(?:"([^"]*)"|'([^']*)')/i);
		const link = (content?.[1] ?? content?.[2])?.trim().replace(/&amp;/g, '&');
		if (link && URL.canParse(link, page)) return new URL(link, page);
	}
}

/** What the drawing library can draw, told by how the file starts. */
export const pictureType = (bytes: Uint8Array) => (bytes[0] === 0x89 && bytes[1] === 0x50 ? 'image/png' : bytes[0] === 0xff && bytes[1] === 0xd8 ? 'image/jpeg' : undefined);

export function coverSvg(title: string, picture?: string): string {
	const { bg, ink, accent } = CURRENT.dark;
	const size = picture ? 64 : 92;
	const words = lines(title, Math.floor((SIDE - PAD * 2) / (size * 0.56)), picture ? 5 : 8);
	const step = size * 1.2;
	const top = picture ? PICTURE : 0;
	const first = top + (SIDE - top - step * words.length) / 2 + size * 0.95;
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIDE}" height="${SIDE}" viewBox="0 0 ${SIDE} ${SIDE}" font-family="Chakra Petch">
<rect width="${SIDE}" height="${SIDE}" fill="${bg}"/>
${picture ? `<image x="0" y="0" width="${SIDE}" height="${PICTURE}" preserveAspectRatio="xMidYMid slice" href="${picture}"/><rect y="${PICTURE}" width="${SIDE}" height="6" fill="${accent}"/>` : `<rect width="${SIDE}" height="12" fill="${accent}"/>`}
${words.map((line, i) => `<text x="${PAD}" y="${(first + step * i).toFixed(1)}" font-size="${size}" font-weight="600" fill="${ink}">${safe(line)}</text>`).join('\n')}
</svg>`;
}
