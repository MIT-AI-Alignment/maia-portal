// Whether an article is already on the forum, so that sharing it again leads to the post that has its discussion.
import type { Post } from './model.ts';

// Parts of a link that say where it was clicked, not which page it is.
const TRACKING = /^(utm_\w+|fbclid|gclid|mc_cid|mc_eid|igshid|si|ref|ref_src|s|smid)$/i;

/** What two links to one article have in common; nothing when it is not a web link. */
export function articleKey(link: string | null | undefined): string | undefined {
	let url: URL;
	try {
		url = new URL((link ?? '').trim());
	} catch {
		return;
	}
	if (!/^https?:$/.test(url.protocol)) return;
	const host = url.hostname.replace(/^www\./, '');
	// An arXiv paper's abstract, PDF and web page, in any version, are one paper.
	const paper = /(^|\.)arxiv\.org$/.test(host) && url.pathname.match(/^\/(?:abs|pdf|html)\/(.+?)(?:v\d+)?(?:\.pdf)?\/?$/);
	if (paper) return `arxiv.org/${paper[1]}`;
	const query = [...url.searchParams].filter(([name]) => !TRACKING.test(name)).map(pair => pair.join('=')).sort().join('&');
	return host + url.pathname.replace(/\/+$/, '') + (query ? `?${query}` : '');
}

/** The first post that shared this article. */
export function originalPost(posts: Post[], link: string | null | undefined): Post | undefined {
	const key = articleKey(link);
	if (!key) return;
	return posts.filter(post => articleKey(post.source?.url) === key).sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
}
