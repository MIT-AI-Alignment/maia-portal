<script lang="ts">
	// Home's feed (feed.ts): project updates, past events and forum posts, newest first. It scrolls with the page, and
	// older events are fetched as the end of it comes near.
	import { onMount, tick } from 'svelte';
	import Avatar from './Avatar.svelte';
	import Heart from './Heart.svelte';
	import Who from './Who.svelte';
	import { canSee, db, live, peopleById } from '../store';
	import { ago, shortDay, time } from '../format';
	import { comingUp, homeFeed } from '../feed';
	import type { PastEvent } from '../feed';
	import { rsvpHost } from '../events';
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

	const asPast = (event: PortalEvent): PastEvent => ({
		id: event.id, title: event.title, start: event.start, end: event.end, location: event.location, url: event.url, summary: event.description,
		...(event.poster ? { image: { src: event.poster, alt: '', kind: 'artwork' } } : {})
	});
	$: ahead = comingUp(schedule.filter(event => event.source !== 'aisf' && event.source !== 'updates').map(asPast));
	// Without its database the portal's own events are made up, so only the calendar's are shown.
	$: own = $live ? $db.events.filter(event => canSee(event.audience, person.role)).map(asPast) : [];
	// Nothing older than the last event fetched shows until the events around it are here too, so nothing appears above what was read.
	$: reached = more && !failed ? calendar[calendar.length - 1]?.start ?? '9999' : '';
	$: entries = [...ahead, ...homeFeed($db, person, [...own, ...calendar], forum).filter(entry => entry.at >= reached)];
	const site = (url: string) => new URL(url).hostname.replace(/^www\./, '');
</script>

<section class="feed" aria-label="Feed">
	<h2>Feed</h2>
	<ul>
		{#each entries as entry (entry.id)}
			<li>
				{#if entry.kind === 'update'}
					<div class="line">
						<Avatar small id={entry.item.by} name={$peopleById.get(entry.item.by)?.name ?? ''} />
						<div>
							<div class="p-small p-muted"><Who id={entry.item.by} />, project update, {ago(entry.at)}</div>
							<a class="title" href="/portal/projects/{entry.project.id}/#status" title="Open the updates of {entry.project.name}">{entry.project.name}</a>
							<p>{entry.item.text}</p>
							<Heart project={entry.project} item={entry.item} />
						</div>
					</div>
				{:else if entry.kind === 'event'}
					<div class="line">
						<span class="mark" aria-hidden="true"><i class="fa-solid fa-calendar-check"></i></span>
						<div class="event" class:pictured={entry.event.image && !broken.has(entry.id)}>
							<div>
								<div class="p-small p-muted">{#if entry.ahead}<strong class="soon">Upcoming</strong>{' '}{/if}{entry.label}, {shortDay(entry.at)}{entry.ahead && time(entry.at) ? `, ${time(entry.at)}` : ''}</div>
								{#if entry.event.url}<a class="title" href={entry.event.url} target="_blank" rel="noopener">{entry.event.title}</a>{:else}<span class="title">{entry.event.title}</span>{/if}
								{#if entry.event.summary}<p class="p-clamp">{entry.event.summary}</p>{/if}
								{#if entry.event.came || entry.event.location}<div class="p-small p-muted">{[entry.event.came ? `${entry.event.came.about && typeof entry.event.came.count === 'number' ? 'About ' : ''}${entry.event.came.count} came` : '', entry.event.location?.split(/,|\s*\(/)[0] ?? ''].filter(Boolean).join(', ')}</div>{/if}
								<div class="acts"><Heart on="event:{entry.event.id}" />{#if rsvpHost(entry.event.url)}<a class="page" class:ahead={entry.ahead} href={entry.event.url} target="_blank" rel="noopener" title="Open {entry.event.title} on {rsvpHost(entry.event.url)}">{entry.ahead ? `RSVP on ${rsvpHost(entry.event.url)}` : rsvpHost(entry.event.url)}<i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i></a>{/if}</div>
							</div>
							{#if entry.event.image && !broken.has(entry.id)}
								<img class={entry.event.image.kind ?? 'photo'} src={entry.event.image.src} alt={entry.event.image.alt} loading="lazy" on:error={() => (broken = new Set([...broken, entry.id]))} />
							{/if}
						</div>
					</div>
				{:else}
					<div class="line">
						<Avatar small id={entry.post.authorId} name={$peopleById.get(entry.post.authorId)?.name ?? ''} />
						<div>
							<div class="p-small p-muted"><Who id={entry.post.authorId} /> posted on the forum, {ago(entry.at)}</div>
							<a class="article" href="/portal/forum/{entry.post.id}/" title="Read and discuss it on the forum">
								{#if entry.post.source}<span class="p-small p-muted"><i class="fa-solid fa-link" aria-hidden="true"></i> {site(entry.post.source.url)}</span>{/if}
								<strong>{entry.post.title.replace(/^Linkpost:\s*/i, '')}</strong>
								<span class="excerpt">{entry.post.paragraphs[0]}</span>
								<span class="p-small p-muted">{entry.comments} {entry.comments === 1 ? 'comment' : 'comments'}</span>
							</a>
							<div class="acts"><Heart on="post:{entry.post.id}" /></div>
						</div>
					</div>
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
	.feed { margin-top: 28px; max-width: 1180px; }
	h2 { margin: 0 0 10px; font-size: 13px; font-weight: 600; color: var(--maia-muted); }
	ul { list-style: none; margin: 0; padding: 0; }
	li { padding: 20px 0; }
	.end { padding: 24px 0 48px; border-top: 1px solid var(--maia-border); text-align: center; }
	li + li { border-top: 1px solid var(--maia-border); }
	.line { display: grid; grid-template-columns: 26px minmax(0, 1fr); gap: 12px; align-items: start; }
	.mark { display: inline-flex; align-items: center; justify-content: center; width: 26px; height: 26px; border-radius: 6px; font-size: 12px; color: var(--maia-accent); background: color-mix(in srgb, var(--maia-accent) 14%, transparent); }
	.title { display: inline-block; margin-top: 2px; font-weight: 600; font-size: 16px; color: inherit; overflow-wrap: anywhere; }
	a.title:hover, .article:hover strong { color: var(--maia-accent); }
	p { margin: 4px 0 8px; max-width: 72ch; white-space: pre-line; overflow-wrap: anywhere; font-size: 14.5px; }
	.event.pictured { display: grid; grid-template-columns: minmax(0, 1fr) 220px; gap: 20px; align-items: start; }
	img { width: 100%; aspect-ratio: 3 / 2; object-fit: cover; border-radius: 8px; background: color-mix(in srgb, var(--maia-ink) 6%, transparent); }
	/* A poster or a face is cut from the bottom, so the top of it always shows. */
	img.portrait, img.artwork { object-position: center 20%; }
	/* A post is a card in the feed: where the article is from, its title and how it starts. */
	.article { display: flex; flex-direction: column; gap: 6px; max-width: 720px; margin-top: 8px; padding: 14px 16px; border: 1px solid var(--maia-border); border-radius: 8px; color: inherit; background: color-mix(in srgb, var(--maia-ink) 4%, transparent); transition: border-color 140ms ease; }
	.article:hover { border-color: color-mix(in srgb, var(--maia-accent) 55%, transparent); }
	.article strong { font-size: 18px; line-height: 1.3; font-weight: 600; }
	.excerpt { display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; font-size: 14.5px; }
	.acts { display: flex; align-items: center; gap: 18px; margin-top: 10px; }
	.page { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; line-height: 1; color: var(--maia-accent); }
	.page i { font-size: 10px; }
	.page:hover { text-decoration: underline; text-underline-offset: 3px; }
	.page.ahead { padding: 9px 14px; border-radius: 999px; font-weight: 600; color: #fff; background: var(--maia-action); }
	.soon { margin-right: 6px; font-weight: 600; color: var(--maia-accent); }
	@media (max-width: 700px) {
		.event.pictured { grid-template-columns: minmax(0, 1fr); gap: 12px; }
		.event.pictured img { order: -1; }
	}
</style>
