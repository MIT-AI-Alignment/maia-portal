// The versions of the update reminder and pop-up being compared on localhost (UpdateOptions.svelte). Everywhere else is
// always DEFAULT. Once one is picked, delete this file, UpdateOptions.svelte and the versions not used.
import { browser } from '$app/environment';
import { writable } from 'svelte/store';

export type Options = { reminder: 'banner' | 'composer' | 'card' | 'floating'; popup: 'simple' | 'preview'; /** Days from today it is pretended to be due; null for the real date. */ due: number | null };
const DEFAULT: Options = { reminder: 'banner', popup: 'simple', due: null };
const KEY = 'maia-portal:update-options';
export const trying = browser && ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

function start(): Options {
	if (!trying) return DEFAULT;
	try {
		return { ...DEFAULT, due: -2, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
	} catch {
		return { ...DEFAULT, due: -2 };
	}
}
export const options = writable<Options>(start());
if (trying) options.subscribe(value => {
	try { localStorage.setItem(KEY, JSON.stringify(value)); } catch { /* storage refused */ }
});
