// The day an article was published, read from its page (api/article), for the forum's linkposts.

/** A date as YYYY-MM-DD, or nothing when it is not a real day or is still to come. Kept as the publisher wrote it, whatever the time zone. */
export function publishedDay(value: unknown, now = new Date()): string | undefined {
	if (typeof value !== 'string') return;
	const written = value.trim();
	const [, year, month, date] = written.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?!\d)/) ?? [];
	// "November 22, 2026" is read as that day in UTC, so that it does not move with the server's own time zone.
	const at = year ? new Date(Date.UTC(+year, +month - 1, +date)) : /[a-z]{3}.*\d{4}/i.test(written) ? new Date(`${written.replace(/(\d{4}).*$/, '$1')} UTC`) : new Date(NaN);
	if (Number.isNaN(at.getTime()) || (year && at.getUTCDate() !== +date) || at.getUTCFullYear() < 1900 || at.getTime() > now.getTime() + 864e5) return;
	return at.toISOString().slice(0, 10);
}

const NAMES = ['article:published_time', 'og:article:published_time', 'datePublished', 'citation_publication_date', 'citation_date', 'citation_online_date', 'parsely-pub-date', 'sailthru.date', 'dc.date.issued', 'dc.date', 'pubdate', 'publish-date', 'date'];

export function articleDate(html: string, url = '', now = new Date()): string | undefined {
	const tags = html.match(/<meta\b[^>]*>/gi) ?? [];
	const attribute = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'))?.slice(1).find(Boolean) ?? '';
	const named = (name: string) => tags.find(tag => ['property', 'name', 'itemprop'].some(key => attribute(tag, key).toLowerCase() === name.toLowerCase()));
	const found: unknown[] = NAMES.map(name => { const tag = named(name); return tag && attribute(tag, 'content'); });
	// What the page tells search engines, then a date beside its main heading, then the only one marked in the page (more than one
	// are often those of other articles it links to), then one in its address.
	const marked = (part: string) => [...part.matchAll(/<time\b[^>]*\sdatetime\s*=\s*["']([^"']+)["']/gi)].map(match => match[1]);
	const heading = html.search(/<h1\b/i);
	const beside = heading < 0 ? '' : html.slice(Math.max(0, heading - 1500), heading + 3000);
	const all = [...new Set(marked(html).map(value => publishedDay(value, now)))];
	found.push(html.match(/"datePublished"\s*:\s*"([^"]+)"/)?.[1], marked(beside)[0],
		beside.replace(/<[^>]*>/g, ' ').match(/\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.? \d{1,2}, \d{4}\b/)?.[0],
		all.length === 1 ? all[0] : undefined, url.match(/\/(\d{4}\/\d{1,2}\/\d{1,2})(?=\/|$)/)?.[1]);
	for (const value of found) { const day = publishedDay(value, now); if (day) return day; }
}
