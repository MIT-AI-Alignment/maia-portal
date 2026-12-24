import adapter from '@sveltejs/adapter-vercel';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	// Consult https://kit.svelte.dev/docs/integrations#preprocessors
	// for more information about preprocessors
	preprocess: vitePreprocess(),

	kit: {
		// Hosted at the domain root.
		paths: { relative: false },
		// Slack posts button presses as a form with no Origin header, which SvelteKit's own check refuses for
		// every address. The same check is made in src/hooks.server.ts, for everything but /portal/api/slack.
		csrf: { checkOrigin: false },
		// Open tabs check for a newer deploy once a minute; the portal layout then reloads on the next link.
		version: { pollInterval: 60000 },
		adapter: adapter({
			runtime: 'nodejs22.x',
			// Atlas can go on sending for minutes after a page or a Slack button is answered (server/portal/atlas.ts).
			maxDuration: 300
		})
	},

	// Add onwarn configuration to handle package warnings
	onwarn: (warning, handler) => {
		if (warning.code.startsWith('a11y-')) {
			return;
		}
		handler(warning);
	}
};

export default config;
