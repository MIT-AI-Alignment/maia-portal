// A graphic from one of Atlas's Slack replies. Slack's servers load it, so there is no sign-in: the address is
// signed and holds only the numbers the reply shows (lib/server/portal/graphic.ts).
import { error } from '@sveltejs/kit';
import { png, signedGraphic } from '$lib/server/portal/graphic';

export async function GET({ url }) {
	const graphic = signedGraphic(url.searchParams.get('d') ?? '', url.searchParams.get('s') ?? '');
	if (!graphic) error(404);
	return new Response(new Uint8Array(await png(graphic)), { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=31536000, immutable', 'x-robots-tag': 'noindex' } });
}
