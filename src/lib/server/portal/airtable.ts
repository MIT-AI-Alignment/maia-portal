// Reads Airtable for Atlas, with the keys the portal already holds for these two bases. Only GET requests are made.
// What may be read is decided in askAirtable.ts.
import { env } from '$env/dynamic/private';
import type { Base, Get } from '../../portal/askAirtable.ts';

/** Each key was made for one job, so the next is tried when one can't open a base. */
const keys = (base: Base) => [...new Set((base === 'people' ? [env.PORTAL_PEOPLE_TOKEN] : [env.PORTAL_FORMS_TOKEN, env.PORTAL_REVIEW_TOKEN, env.PORTAL_PEOPLE_TOKEN]).filter(key => !!key))] as string[];
export const airtableConfigured = () => !!keys('people').length;

/** The layout of a base changes rarely, so it is kept for ten minutes. */
const layouts = new Map<string, { at: number; value: unknown }>();
export const airtableGet: Get = async (base, path, params) => {
	const layout = path.startsWith('meta/');
	const held = layouts.get(path);
	if (layout && held && Date.now() - held.at < 10 * 60_000) return held.value;
	const url = `https://api.airtable.com/v0/${path}${params.length ? `?${new URLSearchParams(params)}` : ''}`;
	let response: Response | undefined;
	for (const key of keys(base)) {
		response = await fetch(url, { headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(15000) });
		if (![401, 403, 404].includes(response.status)) break;
	}
	if (!response?.ok) throw new Error(`Airtable ${response?.status ?? 'has no key'} for ${path}: ${(await response?.text())?.slice(0, 200) ?? ''}`);
	const value = await response.json();
	if (layout) layouts.set(path, { at: Date.now(), value });
	return value;
};
