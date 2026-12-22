// Answers a tab with the parts of its data (lib/portal/parts.ts) that it does not hold yet.
import { split, type Parts, type Tags } from '../../portal/parts.ts';
import type { Database } from '../../portal/model.ts';
import { noteSize } from './size.ts';

const tagOf = async (json: string) => btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(json))))).slice(0, 12);

async function cut(state: Database, meId: string) {
	const parts = split(state, meId);
	const entries = await Promise.all(Object.entries(parts).filter(([, value]) => value !== undefined).map(async ([name, value]) => {
		const json = JSON.stringify(value);
		return { name: name as keyof Parts, value, json, tag: await tagOf(json) };
	}));
	return { parts, entries, tags: Object.fromEntries(entries.map(({ name, tag }) => [name, tag])) as Tags };
}

/** What a page opens with: everything but the long texts, whose tag is left out so that the tab asks for them. */
export async function opening(state: Database, meId: string): Promise<{ state: Database; tags: Tags }> {
	const { parts, entries, tags } = await cut(state, meId);
	const { texts, ...rest } = parts;
	if (Object.keys(texts.applications).length || Object.keys(texts.membership).length) delete tags.texts;
	noteSize('page', entries.filter(entry => entry.name !== 'texts'));
	return { state: rest, tags };
}

/** The parts whose tags are not among `held`, as JSON; null when the tab holds them all. */
export async function newer(state: Database, meId: string, held: Tags): Promise<string | null> {
	const { entries, tags } = await cut(state, meId);
	const sent = entries.filter(({ name, tag }) => held[name] !== tag);
	if (!sent.length) return null;
	noteSize('refresh', sent);
	return `{"parts":{${sent.map(({ name, json }) => `${JSON.stringify(name)}:${json}`).join(',')}},"tags":${JSON.stringify(tags)}}`;
}

/** The tags a tab sent, or null from a tab opened before there were any, which expects everything at once. */
export function heldTags(value: unknown): Tags | null {
	if (typeof value === 'string') try { value = JSON.parse(value); } catch { return null; }
	return value && typeof value === 'object' ? (value as Tags) : null;
}
