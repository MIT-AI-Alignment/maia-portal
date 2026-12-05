// Bringing real MAIA data from Slack into the browser-only demo, on your own machine only.
// The data comes from /portal/api/local-data (tmp/slack-portal.json, never committed). It adds
// the members of #general-members with their photos, and replaces the example events, member
// meetings and forum posts with the real ones. The example people stay, because the example
// cohorts and projects are theirs. "Reset" in the sidebar goes back to the example data.
import { get } from 'svelte/store';
import { db, live } from './store';
import type { Database, Person, PortalEvent, Post } from './model';

type Slack = {
	people: { slackId: string; name: string; title?: string; photo?: string; email?: string }[];
	meetings: { start: string; end?: string; location?: string; topic?: string; readings?: { title: string; url?: string }[]; sourceTs?: string }[];
	events: { title: string; start: string; end?: string; location?: string; url?: string; description?: string; audience?: string }[];
	posts: { url: string; title?: string; sharedBy?: string; sharedAt?: string; note?: string; channel?: string }[];
};

/** Whether this machine has the local data file. */
export async function hasLocalData(): Promise<boolean> {
	if (get(live)) return false;
	try {
		return (await fetch('/portal/api/local-data', { method: 'GET' })).ok;
	} catch {
		return false;
	}
}

const iso = (value?: string) => (value && !Number.isNaN(Date.parse(value)) ? new Date(value).toISOString() : undefined);
const AUDIENCES = ['everyone', 'fellows', 'members', 'organizers', 'exec'] as const;

/** Each post's article text, read through the forum's link reader, a few at a time. */
async function articles(urls: string[]): Promise<Map<string, string[]>> {
	const found = new Map<string, string[]>();
	for (let i = 0; i < urls.length; i += 4) {
		await Promise.all(urls.slice(i, i + 4).map(async url => {
			try {
				const response = await fetch(`/portal/api/article?url=${encodeURIComponent(url)}`, { signal: AbortSignal.timeout(12000) });
				if (!response.ok) return;
				const page = await response.json();
				found.set(url, [...(page.paragraphs?.length ? page.paragraphs : page.description ? [page.description] : [])].slice(0, 40));
				if (page.title) found.set(url + '#title', [page.title]);
			} catch {
				// Left with what Slack said about it.
			}
		}));
	}
	return found;
}

/** A readable title from the link itself, for sites that will not let the reader in (paywalls):
    the last meaningful part of the path, "ai-labs-race-to-agi.html" → "Ai labs race to agi". */
function fromSlug(url: string) {
	const link = new URL(url);
	const part = link.pathname.split('/').filter(Boolean).reverse().find(seg => /[a-z]{3,}-[a-z]/i.test(seg));
	if (!part) return link.hostname.replace(/^www\./, '');
	const words = decodeURIComponent(part).replace(/\.[a-z]+$/i, '').replace(/[-_]+/g, ' ').trim();
	return words.charAt(0).toUpperCase() + words.slice(1);
}

export async function loadLocalData(): Promise<string> {
	if (get(live)) return 'Only the demo can load local data.';
	const response = await fetch('/portal/api/local-data');
	if (!response.ok) return 'No local data found.';
	const data = (await response.json()) as Slack;
	const d = get(db);

	// One entry per name (some people have an old and a new account), and no shared accounts.
	const known = new Set(d.people.map(p => p.name.toLowerCase()));
	const SHARED = /^(mit ai alignment|maia( exec| bot)?)$/i;
	const people: Person[] = (data.people ?? []).filter(p => {
		const key = p.name?.toLowerCase();
		if (!key || SHARED.test(p.name) || known.has(key)) return false;
		known.add(key);
		return true;
	}).map(p => ({
		id: 'slack-' + p.slackId.toLowerCase(), name: p.name, email: p.email || `${p.slackId.toLowerCase()}@slack.invalid`,
		role: 'member', year: '', course: '', joined: '2026-09-01', active: true,
		titles: p.title ? [p.title] : undefined, photo: p.photo || undefined
	}));
	const everyone = [...d.people, ...people];
	const byName = (name?: string) => (name ? everyone.find(p => p.name.toLowerCase() === name.toLowerCase()) : undefined);
	const meetingsProject = d.projects.find(p => /member meeting|^mm prep/i.test(p.name));

	const meetings: PortalEvent[] = (data.meetings ?? []).flatMap((m, i) => {
		const start = iso(m.start);
		if (!start) return [];
		return [{
			id: `slack-mm-${i}`, title: m.topic || 'Member meeting', start, end: iso(m.end), source: 'portal', kind: 'meeting', audience: 'members',
			projectId: meetingsProject?.id, location: m.location || undefined,
			sections: [{ id: `slack-mm-${i}-s`, name: m.location || 'Office', place: 'office' }],
			readings: (m.readings ?? []).filter(r => r.title).map(r => ({ title: r.title, url: r.url || undefined }))
		} satisfies PortalEvent];
	});
	const events: PortalEvent[] = (data.events ?? []).flatMap((e, i) => {
		const start = iso(e.start);
		if (!start || !e.title) return [];
		return [{
			id: `slack-ev-${i}`, title: e.title, start, end: iso(e.end), source: 'portal', kind: /speaker|talk|lecture/i.test(e.title) ? 'speaker' : /social|dinner|party|game/i.test(e.title) ? 'social' : 'other',
			audience: AUDIENCES.find(a => a === e.audience) ?? 'everyone', location: e.location || undefined, url: /^https:\/\//.test(e.url ?? '') ? e.url : undefined,
			description: e.description || undefined
		} satisfies PortalEvent];
	});

	const shared = (data.posts ?? []).filter(p => /^https?:\/\//.test(p.url));
	const read = await articles(shared.map(p => p.url));
	const fallbackAuthor = d.people.find(p => p.role === 'exec') ?? d.people[0];
	const posts: Post[] = shared.map((p, i) => {
		const author = byName(p.sharedBy) ?? fallbackAuthor;
		const title = p.title || read.get(p.url + '#title')?.[0] || fromSlug(p.url);
		const note = p.note?.trim() ? [`${p.sharedBy ?? author.name}${p.channel ? ` in #${p.channel.replace(/^#/, '')}` : ''}: ${p.note.trim()}`] : [];
		const body = read.get(p.url) ?? [];
		return {
			id: `slack-post-${i}`, title: `Linkpost: ${title}`.slice(0, 200), authorId: author.id, createdAt: iso(p.sharedAt) ?? new Date().toISOString(),
			source: { label: new URL(p.url).hostname.replace(/^www\./, ''), url: p.url },
			paragraphs: [...note, ...body].length ? [...note, ...body] : [`Shared${p.channel ? ` in #${p.channel.replace(/^#/, '')}` : ''}. Open the original to read it.`]
		};
	});

	const next: Database = {
		...d,
		people: everyone,
		events: [...events, ...meetings].sort((a, b) => a.start.localeCompare(b.start)),
		rsvps: {}, checkins: {},
		posts: posts.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
		annotations: [], comments: []
	};
	db.set(next);
	return `Loaded ${people.length} people, ${meetings.length} member meetings, ${events.length} events and ${posts.length} posts from Slack.`;
}
