// Draws the Luma cover of a member meeting from its first reading (lib/portal/readingCover.ts).
import { coverSvg, pagePicture, pictureType } from '../../portal/readingCover.ts';
import { downloadPage, downloadPicture } from './download.ts';
import { draw } from './graphic.ts';

async function pictureOf(link: string): Promise<string | undefined> {
	try {
		const { html, url } = await downloadPage(new URL(link));
		const at = pagePicture(html, url);
		if (!at) return;
		const bytes = await downloadPicture(at);
		const type = pictureType(bytes);
		return type && `data:${type};base64,${Buffer.from(bytes).toString('base64')}`;
	} catch {
		// A PDF, or a site that turns the portal away: the title alone.
	}
}

export async function readingCover(reading?: { title: string; url?: string }): Promise<Uint8Array | undefined> {
	if (!reading) return;
	// A reading added with no title is called by its address.
	const title = URL.canParse(reading.title) ? new URL(reading.title).hostname.replace(/^www\./, '') : reading.title;
	return draw(coverSvg(title, reading.url ? await pictureOf(reading.url) : undefined));
}
