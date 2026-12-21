// Atlas's graphics (atlasGraphic.ts) as pictures. Slack loads a picture from an address, so the address holds the
// whole graphic, signed: /portal/api/graphic draws only what this portal signed, and nothing is stored.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { env } from '$env/dynamic/private';
import { Resvg } from '@resvg/resvg-js';
import { svg, type Graphic } from '../../portal/atlasGraphic.ts';
import medium from './fonts/ChakraPetch-Medium.ttf?inline';
import semibold from './fonts/ChakraPetch-SemiBold.ttf?inline';

const sign = (data: string) => createHmac('sha256', env.ATLAS_SIGNING_SECRET!).update(`graphic:${data}`).digest('base64url');

export function graphicUrl(origin: string, graphic: Graphic): string | undefined {
	if (!env.ATLAS_SIGNING_SECRET) return;
	const data = Buffer.from(JSON.stringify(graphic)).toString('base64url');
	return `${origin}/portal/api/graphic/?d=${data}&s=${sign(data)}`;
}

/** The graphic an address holds, when this portal signed it. */
export function signedGraphic(data: string, signature: string): Graphic | undefined {
	if (!env.ATLAS_SIGNING_SECRET) return;
	const [given, right] = [Buffer.from(signature), Buffer.from(sign(data))];
	if (given.length !== right.length || !timingSafeEqual(given, right)) return;
	return JSON.parse(Buffer.from(data, 'base64url').toString());
}

// The drawing library reads fonts from files only, so the two weights are written out once for each server.
let fonts: Promise<string[]> | undefined;
const fontFiles = () => (fonts ??= Promise.all([medium, semibold].map(async (font, i) => {
	const path = join(tmpdir(), `atlas-chakra-${i}.ttf`);
	await writeFile(path, Buffer.from(font.slice(font.indexOf(',') + 1), 'base64'));
	return path;
})));

export async function png(graphic: Graphic): Promise<Uint8Array> {
	const picture = new Resvg(svg(graphic), { fitTo: { mode: 'zoom', value: 2 }, font: { fontFiles: await fontFiles(), loadSystemFonts: false, defaultFontFamily: 'Chakra Petch' } });
	return picture.render().asPng();
}
