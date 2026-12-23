// Atlas's graphics (atlasGraphic.ts, atlasChart.ts) as pictures. Slack loads a picture from an address, so the address holds the
// whole graphic, signed: /portal/api/graphic draws only what this portal signed, and nothing is stored.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { env } from '$env/dynamic/private';
import { Resvg } from '@resvg/resvg-js';
import { svg, type Graphic } from '../../portal/atlasGraphic.ts';
import { chartSvg, type Chart } from '../../portal/atlasChart.ts';
import { CHAKRA } from './fonts/chakra.ts';

const sign = (data: string) => createHmac('sha256', env.ATLAS_SIGNING_SECRET!).update(`graphic:${data}`).digest('base64url');

/** Raised when the drawing changes, so that Slack and the CDN, which keep a picture for good, fetch the new one. */
const DRAWN = 3;

export function graphicUrl(origin: string, graphic: Graphic | Chart): string | undefined {
	if (!env.ATLAS_SIGNING_SECRET) return;
	const data = Buffer.from(JSON.stringify(graphic)).toString('base64url');
	return `${origin}/portal/api/graphic/?d=${data}&s=${sign(data)}&v=${DRAWN}`;
}

/** The graphic an address holds, when this portal signed it. */
export function signedGraphic(data: string, signature: string): Graphic | Chart | undefined {
	if (!env.ATLAS_SIGNING_SECRET) return;
	const [given, right] = [Buffer.from(signature), Buffer.from(sign(data))];
	if (given.length !== right.length || !timingSafeEqual(given, right)) return;
	return JSON.parse(Buffer.from(data, 'base64url').toString());
}

// The drawing library reads fonts from files only, so the two weights are written out once for each server.
let fonts: Promise<string[]> | undefined;
const fontFiles = () => (fonts ??= Promise.all(CHAKRA.map(async (font, i) => {
	const path = join(tmpdir(), `atlas-chakra-latin-${i}.ttf`);
	await writeFile(path, Buffer.from(font, 'base64'));
	return path;
})));

export const png = (graphic: Graphic | Chart) => draw('series' in graphic ? chartSvg(graphic) : svg(graphic), 2);

export async function draw(drawing: string, zoom = 1): Promise<Uint8Array> {
	const picture = new Resvg(drawing, { fitTo: { mode: 'zoom', value: zoom }, font: { fontFiles: await fontFiles(), loadSystemFonts: false, defaultFontFamily: 'Chakra Petch' } });
	return picture.render().asPng();
}
