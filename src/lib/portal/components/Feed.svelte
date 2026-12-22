<script lang="ts">
	// Home's feed (feed.ts): what is coming up, then project updates, past events, forum posts and forecasting questions, newest
	// first. Every item opens the same way: what it is, then its title in large type. It scrolls with the page, and older events
	// are fetched as the end of it comes near.
	import { onMount, tick } from 'svelte';
	import { browser } from '$app/environment';
	import Avatar from './Avatar.svelte';
	import Heart from './Heart.svelte';
	import Who from './Who.svelte';
	import { canSee, db, live, peopleById } from '../store';
	import { ago, dayNumber, monthShort, percent, shortDay, time } from '../format';
	import { median } from '../brier';
	import ForecastControl from './ForecastControl.svelte';
	import { comingUp, homeFeed } from '../feed';
	import type { PastEvent } from '../feed';
	import { rsvpHost } from '../events';
	import { goingTo } from '../home';
	import { EVENT_KINDS } from '../model';
	import type { Person, PortalEvent } from '../model';

	export let person: Person;
	/** Whether the forum is open to this person. */
	export let forum: boolean;
	/** Everything this person can attend (schedule.ts). Their own cohort's sessions and project due dates are left out. */
	export let schedule: PortalEvent[];

	let calendar: PastEvent[] = [];
	/** Whether there are older events still to fetch. */
	let more = true;
	let loading = false;
	let failed = false;
	let end: HTMLElement;
	/** Pictures that did not load are left out. */
	let broken = new Set<string>();

	async function older() {
		if (loading || !more) return;
		loading = true;
		failed = false;
		try {
			const response = await fetch(`/portal/api/past-events?from=${calendar.length}`);
			if (!response.ok) throw new Error(`Past events responded ${response.status}`);
			const page: { events: PastEvent[]; more: boolean } = await response.json();
			calendar = [...calendar, ...page.events];
			more = page.more;
		} catch (error) {
			console.error(error);
			failed = true;
		} finally {
			loading = false;
		}
	}

	onMount(() => {
		// Watching starts over after each page, so a page too short to push the end out of reach fetches the next one.
		const watch = new IntersectionObserver(async seen => {
			if (!seen.some(one => one.isIntersecting)) return;
			watch.disconnect();
			await older();
			await tick();
			if (more && !failed && end) watch.observe(end);
		}, { rootMargin: '800px' });
		watch.observe(end);
		return () => watch.disconnect();
	});

	/** What each event's Partiful or Luma page shows: its cover and how many have signed up (api/event-pages). */
	let pages: Record<string, { image?: string; going?: number }> = {};
	const looked = new Set<string>();
	async function look(events: PastEvent[]) {
		const urls = [...new Set(events.map(event => event.url ?? '').filter(url => rsvpHost(url) && !looked.has(url)))].slice(0, 20);
		if (!urls.length) return;
		urls.forEach(url => looked.add(url));
		try {
			const response = await fetch(`/portal/api/event-pages?${new URLSearchParams(urls.map(url => ['url', url]))}`);
			if (!response.ok) throw new Error(`Event pages responded ${response.status}`);
			pages = { ...pages, ...(await response.json()).pages };
		} catch (error) {
			console.error(error);
		}
	}
	/** When each article was published, for posts that were made before they kept it (api/article). */
	let dates: Record<string, string> = {};
	const read = new Set<string>();
	async function dated(urls: string[]) {
		for (const url of urls) {
			if (read.has(url)) continue;
			read.add(url);
			try {
				const response = await fetch(`/portal/api/article?date&${new URLSearchParams({ url })}`);
				// A site that cannot be read leaves the card with the day the post was shared.
				const day = response.ok ? (await response.json()).published : undefined;
				if (day) dates = { ...dates, [url]: day };
			} catch (error) {
				console.error(error);
			}
		}
	}
	/** An event with its page's cover, unless a poster was uploaded for it here, and how many have signed up: on its page, or here when it has none. */
	const withPage = (event: PastEvent, known: typeof pages): PastEvent => {
		const page = known[event.url ?? ''];
		const here = schedule.find(one => one.id === event.id);
		return {
			...event, going: rsvpHost(event.url) ? page?.going : here && goingTo($db, here).length,
			...(page?.image && !event.image ? { image: { src: page.image, alt: '', kind: 'cover' } } : {})
		};
	};

	const asPast = (event: PortalEvent): PastEvent => ({
		id: event.id, title: event.title, start: event.start, end: event.end, location: event.location, url: event.url, summary: event.description, ...(event.kind && event.kind !== 'other' ? { sort: EVENT_KINDS[event.kind] } : {}),
		...(event.poster ? { image: { src: event.poster, alt: '', kind: 'artwork' } } : {})
	});
	$: coming = schedule.filter(event => event.source !== 'aisf' && event.source !== 'updates').map(asPast);
	$: ahead = comingUp(coming.map(event => withPage(event, pages)));
	// Without its database the portal's own events are made up, so only the calendar's are shown.
	$: own = $live ? $db.events.filter(event => canSee(event.audience, person.role)).map(asPast) : [];
	$: if (browser) void look([...ahead.flatMap(entry => (entry.kind === 'event' ? [entry.event] : [])), ...own.filter(event => event.start < new Date().toISOString())]);
	// Nothing older than the last event fetched shows until the events around it are here too, so nothing appears above what was read.
	$: reached = more && !failed ? calendar[calendar.length - 1]?.start ?? '9999' : '';
	$: entries = [...ahead, ...homeFeed($db, person, [...own.map(event => withPage(event, pages)), ...calendar], forum).filter(entry => entry.at >= reached)];
	$: if (browser) void dated(entries.flatMap(entry => (entry.kind === 'post' && entry.post.source && !entry.post.source.date ? [entry.post.source.url] : [])));
	const thisYear = String(new Date().getFullYear());
	/** The address up to its first comma, and nothing for a place never filled in. */
	const place = (event: PastEvent) => (/^tb[dac]$/i.test(event.location?.trim() ?? '') ? '' : event.location?.split(/,|\s*\(/)[0] ?? '');
	const came = (event: PastEvent) => (event.came ? `${event.came.about && typeof event.came.count === 'number' ? 'About ' : ''}${event.came.count} came` : '');
	const detail = (event: PastEvent, ahead = false) => [ahead ? [shortDay(event.start), time(event.start)].filter(Boolean).join(', ') : '', came(event), place(event)].filter(Boolean).join(', ');
	const kindOf = (label: string, ahead = false) => (ahead ? `Upcoming ${label[0].toLowerCase()}${label.slice(1)}` : label);
	const paragraphs = (text: string) => text.split(/\n\s*\n/).map(part => part.trim()).filter(Boolean);
	/** A question's median, and what this person said. */
	const said = (id: string, all: typeof $db.forecasts) => {
		const on = all.filter(f => f.questionId === id);
		return { mine: on.find(f => f.personId === person.id)?.p, middle: median(on.map(f => f.p)) };
	};
	const site = (url: string) => new URL(url).hostname.replace(/^www\./, '');
</script>

<section class="feed" aria-label="Feed">
	<ul>
		{#each entries as entry (entry.id)}
			{@const ahead = entry.kind === 'event' && !!entry.ahead}
			<li class:ahead>
				{#if entry.kind === 'update'}
					<span class="mark" aria-hidden="true"><i class={entry.project.icon}></i></span>
					<article>
						<div class="kind"><span>Project update</span><time datetime={entry.at}>{ago(entry.at)}</time></div>
						<h3><a href="/portal/projects/{entry.project.id}/#status" title="Open the updates of {entry.project.name}">{entry.project.name}</a></h3>
						<div class="by"><Avatar small id={entry.item.by} name={$peopleById.get(entry.item.by)?.name ?? ''} /><Who id={entry.item.by} /></div>
						{#each paragraphs(entry.item.text) as part}<p>{part}</p>{/each}
						<div class="acts"><Heart project={entry.project} item={entry.item} /></div>
					</article>
				{:else if entry.kind === 'event'}
					{@const image = broken.has(entry.id) ? undefined : entry.event.image}
					{@const host = rsvpHost(entry.event.url)}
					<span class="mark date" aria-hidden="true"><span>{monthShort(entry.at)}</span><strong>{dayNumber(entry.at)}</strong></span>
					<article class:thumbed={image && image.kind !== 'photo'}>
						<div class="words">
							<div class="kind"><span>{kindOf(entry.label, ahead)}</span>{#if !ahead && entry.at.slice(0, 4) !== thisYear}<time datetime={entry.at}>{entry.at.slice(0, 4)}</time>{/if}</div>
							<h3>{#if entry.event.url}<a href={entry.event.url} target="_blank" rel="noopener">{entry.event.title}</a>{:else}{entry.event.title}{/if}</h3>
							{#if detail(entry.event, ahead)}<div class="by">{detail(entry.event, ahead)}</div>{/if}
							{#if entry.event.summary}<p class="p-clamp">{entry.event.summary}</p>{/if}
						</div>
						{#if image}
							<img class={image.kind ?? 'photo'} src={image.src} alt={image.alt} loading="lazy" on:error={() => (broken = new Set([...broken, entry.id]))} />
						{/if}
						<div class="acts">
							{#if ahead && host}<a class="p-btn primary" href={entry.event.url} target="_blank" rel="noopener" title="Open {entry.event.title} on {host}">RSVP on {host}</a>{/if}
							{#if ahead && entry.event.going}<span class="going">{entry.event.going} signed up</span>{/if}
							<Heart on="event:{entry.event.id}" />
							{#if !ahead && host}<a class="out" href={entry.event.url} target="_blank" rel="noopener" title="Open {entry.event.title} on {host}">{host}<i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i></a>{/if}
						</div>
					</article>
				{:else if entry.kind === 'post'}
					<span class="mark" aria-hidden="true"><i class="fa-solid fa-comments"></i></span>
					<article>
						<div class="kind"><span>Forum post</span><time datetime={entry.at}>{entry.post.source ? 'Shared ' : ''}{ago(entry.at)}</time></div>
						<div class="by first"><Avatar small id={entry.post.authorId} name={$peopleById.get(entry.post.authorId)?.name ?? ''} /><Who id={entry.post.authorId} /></div>
						<a class="card" href="/portal/forum/{entry.post.id}/" title="Read and discuss it on the forum">
							{#if entry.post.source}{@const day = entry.post.source.date ?? dates[entry.post.source.url]}<span class="from">{site(entry.post.source.url)}{#if day}<time datetime={day}>Published {shortDay(day)}</time>{/if}</span>{/if}
							<h3>{entry.post.title.replace(/^Linkpost:\s*/i, '')}</h3>
							<span class="excerpt">{entry.post.paragraphs[0]}</span>
						</a>
						<div class="acts"><Heart on="post:{entry.post.id}" /><a class="out" href="/portal/forum/{entry.post.id}/" title="Read the comments"><i class="fa-regular fa-comment" aria-hidden="true"></i>{entry.comments} {entry.comments === 1 ? 'comment' : 'comments'}</a></div>
					</article>
				{:else}
					{@const question = entry.question}
					{@const answers = said(question.id, $db.forecasts)}
					<span class="mark" aria-hidden="true"><i class="fa-solid fa-chart-line"></i></span>
					<article>
						<div class="kind"><span>{question.outcome !== undefined ? 'Forecast resolved' : 'Forecast'}</span><time datetime={entry.at}>{ago(entry.at)}</time></div>
						<h3><a href="/portal/forum/?tab=forecasts#{question.id}" title="Open this question on the forum">{question.title}</a></h3>
						{#if question.outcome !== undefined}
							<dl>
								<div><dt>Answer</dt><dd class:p-ok={question.outcome} class:p-bad={!question.outcome}>{question.outcome ? 'Yes' : 'No'}</dd></div>
								{#if answers.middle !== undefined}<div><dt>Community said</dt><dd class="p-num">{percent(answers.middle)}</dd></div>{/if}
								{#if answers.mine !== undefined}<div><dt>You said</dt><dd class="p-num">{percent(answers.mine)}</dd></div>{/if}
							</dl>
						{:else}
							<div class="by">{#if question.authorId}<Avatar small id={question.authorId} name={$peopleById.get(question.authorId)?.name ?? ''} /><Who id={question.authorId} fallback="A member" />{/if}<span>Closes {shortDay(question.closes)}</span></div>
							<ForecastControl {question} />
						{/if}
						<div class="acts"><Heart on="question:{question.id}" /></div>
					</article>
				{/if}
			</li>
		{/each}
	</ul>
	<div class="end p-small p-muted" bind:this={end} role="status">
		{#if failed}Older events could not be loaded. <button type="button" class="p-link" title="Load older events" on:click={older}>Try again</button>
		{:else if more}Loading…
		{:else}{entries.length ? 'That’s everything.' : 'Nothing here yet.'}{/if}
	</div>
</section>

<style>
	.feed { min-width: 0; }
	ul { list-style: none; margin: 0; padding: 0; }
	li { display: grid; grid-template-columns: 40px minmax(0, 1fr); gap: 16px; align-items: start; padding: 28px 0; }
	li:first-child { padding-top: 0; }
	li + li { border-top: 1px solid var(--maia-border); }
	/* What is still to come stands apart from what has happened. */
	li.ahead { margin-bottom: 16px; padding: 20px; border: 1px solid color-mix(in srgb, var(--maia-accent) 35%, var(--maia-border)); border-radius: 12px; background: color-mix(in srgb, var(--maia-accent) 7%, var(--maia-card)); }
	li.ahead + li:not(.ahead) { border-top: 0; padding-top: 16px; }

	.mark { display: flex; align-items: center; justify-content: center; width: 40px; height: 40px; border-radius: 10px; font-size: 16px; color: var(--maia-accent); background: color-mix(in srgb, var(--maia-accent) 13%, transparent); }
	.date { flex-direction: column; height: 44px; color: var(--maia-ink); background: color-mix(in srgb, var(--maia-ink) 7%, transparent); line-height: 1.05; }
	.date span { font-size: 11px; color: var(--maia-muted); }
	.date strong { font-size: 18px; font-weight: 600; font-variant-numeric: tabular-nums; }
	.ahead .date { color: #fff; background: var(--maia-action); }
	.ahead .date span { color: inherit; opacity: 0.85; }

	/* The same for every item: what it is, then its title. */
	.kind { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; font-size: 15px; font-weight: 600; line-height: 1.35; color: var(--maia-accent); }
	.kind time { flex: none; font-size: 13px; font-weight: 400; color: var(--maia-muted); }
	h3 { margin: 2px 0 0; font-size: 22px; font-weight: 600; line-height: 1.25; letter-spacing: -0.01em; text-transform: none; text-wrap: balance; overflow-wrap: anywhere; }
	h3 a { color: inherit; transition: color 140ms ease; }
	h3 a:hover, .card:hover h3 { color: var(--maia-accent); }
	.by { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 8px; margin-top: 6px; font-size: 14px; color: var(--maia-muted); }
	.by :global(.p-who) { color: var(--maia-ink); }
	p { margin: 10px 0 0; max-width: 64ch; white-space: pre-line; overflow-wrap: anywhere; font-size: 15px; line-height: 1.55; }
	.acts { display: flex; align-items: center; flex-wrap: wrap; gap: 10px 20px; margin-top: 16px; }
	.going { font-size: 15px; font-weight: 600; }
	.out { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; line-height: 1; color: var(--maia-muted); transition: color 140ms ease; }
	.out:hover { color: var(--maia-accent); }
	.out .fa-arrow-up-right-from-square { font-size: 10px; }

	/* A photo MAIA took runs the width of the column. A cover or a portrait sits beside the words. */
	img { display: block; object-fit: cover; border-radius: 10px; background: color-mix(in srgb, var(--maia-ink) 6%, transparent); }
	img.photo { width: 100%; margin-top: 14px; aspect-ratio: 16 / 9; }
	.thumbed { display: grid; grid-template-columns: minmax(0, 1fr) 148px; column-gap: 20px; align-items: start; }
	.thumbed img { grid-column: 2; grid-row: 1 / span 2; width: 100%; aspect-ratio: 1; object-position: center 20%; }
	.thumbed .acts { grid-column: 1; }
	.by.first { margin-bottom: 12px; }

	/* An article shared on the forum, as a card. */
	.card { display: block; padding: 16px 18px; border: 1px solid var(--maia-border); border-radius: 10px; color: inherit; background: var(--maia-card); transition: border-color 140ms ease; }
	.card:hover { border-color: color-mix(in srgb, var(--maia-accent) 55%, transparent); }
	.from { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 12px; font-size: 13px; color: var(--maia-muted); }
	.excerpt { display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; margin-top: 8px; font-size: 15px; line-height: 1.55; color: color-mix(in srgb, var(--maia-ink) 82%, transparent); }

	dl { display: flex; flex-wrap: wrap; gap: 8px 36px; margin: 14px 0 0; }
	dt { font-size: 13px; color: var(--maia-muted); }
	dd { margin: 0; font-size: 22px; font-weight: 600; line-height: 1.3; }

	.end { padding: 28px 0 48px; border-top: 1px solid var(--maia-border); text-align: center; }
	@media (max-width: 560px) {
		li { grid-template-columns: 36px minmax(0, 1fr); gap: 12px; padding: 22px 0; }
		li.ahead { padding: 16px; }
		.mark { width: 36px; height: 36px; font-size: 14px; }
		.date { height: 42px; }
		h3 { font-size: 19px; }
		.thumbed { grid-template-columns: minmax(0, 1fr) 84px; column-gap: 12px; }
		.thumbed img { grid-row: 1; }
		.thumbed .acts { grid-column: 1 / -1; }
	}
</style>
