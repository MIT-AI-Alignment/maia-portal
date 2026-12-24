<script lang="ts">
	// Home's feed (feed.ts): briefs, past events, forum posts and forecasting questions, roughly newest first. Every
	// item is a card that opens the same way: what it is and when, then its title in large type. It scrolls with the page, and older events
	// are fetched as the end of it comes near.
	import { onMount, tick } from 'svelte';
	import { browser } from '$app/environment';
	import Avatar from './Avatar.svelte';
	import UpdateText from './UpdateText.svelte';
	import Heart from './Heart.svelte';
	import Who from './Who.svelte';
	import { canSee, db, live, peopleById } from '../store';
	import { ago, shortDay } from '../format';
	import { answerOf, closing, settled, show } from '../rounds';
	import ForecastControl from './ForecastControl.svelte';
	import { withoutLoose } from '../opening';
	import { asFeedEvent, homeFeed, mixed, withCover } from '../feed';
	import { covers, look } from '../eventCovers';
	import type { PastEvent } from '../feed';
	import { rsvpHost } from '../events';
	import { insider } from '../opening';
	import type { Person } from '../model';

	export let person: Person;
	/** Whether the forum's posts are open to this person. */
	export let forum: boolean;

	let calendar: PastEvent[] = [];
	/** Whether there are older events still to fetch. */
	let more = true;
	/** How many were checked in to each of the portal's own past events. */
	let checkedIn: Record<string, number> = {};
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
			const page: { events: PastEvent[]; own?: Record<string, number>; more: boolean } = await response.json();
			calendar = [...calendar, ...page.events];
			if (page.own) checkedIn = page.own;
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
	// Without its database the portal's own events are made up, so only the calendar's are shown.
	$: own = $live ? $db.events.filter(event => canSee(event.audience, person.role)).map(asFeedEvent) : [];
	$: if (browser) void look(own.filter(event => event.start < new Date().toISOString()));
	// No event older than the last one fetched shows until those around it are here too, so nothing appears above what was read.
	$: fetching = more && !failed;
	$: reached = fetching ? calendar[calendar.length - 1]?.start ?? '9999' : '';
	$: entries = mixed(homeFeed(withoutLoose($db), person, [...own.map(event => ({ ...withCover(event, $covers[event.url ?? '']), ...(checkedIn[event.id] ? { came: { count: checkedIn[event.id], about: false, checked: true } } : {}) })), ...calendar], forum).filter(entry => entry.kind !== 'event' || entry.at >= reached), fetching);
	$: if (browser) void dated(entries.flatMap(entry => (entry.kind === 'post' && entry.post.source && !entry.post.source.date ? [entry.post.source.url] : [])));
	/** The address up to its first comma, and nothing for a place never filled in. */
	const place = (event: PastEvent) => (/^tb[dac]$/i.test(event.location?.trim() ?? '') ? '' : event.location?.split(/,|\s*\(/)[0] ?? '');
	/** How many attended, or for an event nobody counted, how many had said they were going. */
	const came = ({ came, going }: PastEvent) =>
		came ? `${came.about && typeof came.count === 'number' ? 'About ' : ''}${came.count} ${came.checked ? 'checked in' : 'attended'}` : going ? `${going} RSVPed` : '';
	const said = (id: string, all: typeof $db.forecasts) => all.find(f => f.questionId === id && f.personId === person.id && !f.sealed)?.p;
	const site = (url: string) => new URL(url).hostname.replace(/^www\./, '');
</script>

<section class="feed" aria-labelledby="feed-title">
	<h2 id="feed-title">Feed</h2>
	<ul>
		{#each entries as entry (entry.id)}
			{#if entry.kind === 'update'}
				<li class="p-card">
					<div class="words">
						<div class="kind"><i class={entry.project.icon} aria-hidden="true"></i><span>Biweekly Brief</span><time datetime={entry.at}>{ago(entry.at)}</time></div>
						<h3>{#if insider(person)}<a href="/portal/projects/{entry.project.id}/#status" title="Open the briefs of {entry.project.name}">{entry.project.name}</a>{:else}{entry.project.name}{/if}</h3>
						<div class="by"><Avatar peek small id={entry.item.by} name={$peopleById.get(entry.item.by)?.name ?? ''} /><Who id={entry.item.by} /></div>
						<UpdateText text={entry.item.text} />
						<div class="acts"><Heart project={entry.project} item={entry.item} /></div>
					</div>
				</li>
			{:else if entry.kind === 'event'}
				{@const image = broken.has(entry.id) ? undefined : entry.event.image}
				{@const host = rsvpHost(entry.event.url)}
				<li class="p-card {image ? (image.kind ?? 'photo') : ''}" class:beside={image && image.kind !== 'photo'}>
					{#if image}<div class="art"><img src={image.src} alt={image.alt} loading="lazy" on:error={() => (broken = new Set([...broken, entry.id]))} /></div>{/if}
					<div class="words">
						<div class="kind"><i class="fa-solid {/speaker/i.test(entry.label) ? 'fa-microphone' : 'fa-calendar'}" aria-hidden="true"></i><span>{entry.label}</span><time datetime={entry.at}>{shortDay(entry.at)}</time></div>
						<h3>{#if entry.event.url}<a href={entry.event.url} target="_blank" rel="noopener">{entry.event.title}</a>{:else}{entry.event.title}{/if}</h3>
						{#if came(entry.event) || place(entry.event)}<div class="by">{#if came(entry.event)}<span class="count"><i class="fa-solid fa-user-group" aria-hidden="true"></i>{came(entry.event)}</span>{/if}{#if place(entry.event)}<span>{place(entry.event)}</span>{/if}</div>{/if}
						{#if entry.event.summary}<p class="p-clamp">{entry.event.summary}</p>{/if}
						<div class="acts">
							<Heart on="event:{entry.event.id}" />
							{#if host}<a class="out" href={entry.event.url} target="_blank" rel="noopener" title="Open {entry.event.title} on {host}">{host}</a>{/if}
						</div>
					</div>
				</li>
			{:else if entry.kind === 'post'}
				<li class="p-card">
					<div class="words">
						<div class="kind"><i class="fa-solid fa-comments" aria-hidden="true"></i><span>Forum post</span><time datetime={entry.at}>{entry.post.source ? 'Shared ' : ''}{ago(entry.at)}</time></div>
						<h3><a href="/portal/forum/{entry.post.id}/" title="Read and discuss it on the forum">{entry.post.title.replace(/^Linkpost:\s*/i, '')}</a></h3>
						<div class="by"><Avatar peek small id={entry.post.authorId} name={$peopleById.get(entry.post.authorId)?.name ?? ''} /><Who id={entry.post.authorId} /></div>
						{#if entry.post.source}
							{@const day = entry.post.source.date ?? dates[entry.post.source.url]}
							<a class="article" href="/portal/forum/{entry.post.id}/" title="Read and discuss it on the forum">
								<span class="from"><span>{site(entry.post.source.url)}</span>{#if day}<time datetime={day}>Published {shortDay(day)}</time>{/if}</span>
								<span class="excerpt">{entry.post.paragraphs[0]}</span>
							</a>
						{:else}<p class="excerpt">{entry.post.paragraphs[0]}</p>{/if}
						<div class="acts"><Heart on="post:{entry.post.id}" /><a class="out" href="/portal/forum/{entry.post.id}/" title="Read the comments"><i class="fa-regular fa-comment" aria-hidden="true"></i>{entry.comments} {entry.comments === 1 ? 'comment' : 'comments'}</a></div>
					</div>
				</li>
			{:else if entry.kind === 'thanks'}
				{@const from = entry.thanks.fromId}
				<li class="p-card">
					<div class="words">
						<div class="kind"><i class="fa-solid fa-heart" aria-hidden="true"></i><span>Appreciation</span><time datetime={entry.at}>{ago(entry.at)}</time></div>
						<h3><a href="/portal/account/?tab=appreciation&pane=received" title="Open your appreciation">{$peopleById.get(from)?.name ?? 'Someone'} sent you appreciation</a></h3>
						<p>{entry.thanks.text}</p>
						<div class="acts"><Heart on="thanks:{entry.thanks.id}" /></div>
					</div>
				</li>
			{:else if entry.kind === 'round'}
				<li class="p-card">
					<div class="words">
						<div class="kind"><i class="fa-solid fa-chart-line" aria-hidden="true"></i><span>Forecasts</span><time datetime={entry.at}>{ago(entry.at)}</time></div>
						<h3><a href="/portal/forum/?tab=forecasts&set={entry.round.id}" title="Open the questions">{entry.round.name}</a></h3>
						{#if entry.round.by}<span class="said">Curated by <Who id={entry.round.by.id} fallback={entry.round.by.name} /></span>{/if}
						<p>{entry.total} forecasts for the end of March, from the next Claude and GPT to OpenAI’s IPO. Answer all of them to be ranked. You can change your answers until this forecast set closes {closing(entry.round)}.</p>
						<div class="acts"><Heart on="round:{entry.round.id}" /><a class="p-btn {entry.done < entry.total ? 'primary' : ''}" href="/portal/forum/?tab=forecasts&set={entry.round.id}" title="Open the questions">{entry.done === entry.total ? 'Change answers' : entry.done ? 'Continue' : 'Forecast'}</a><span class="said">{entry.done} of {entry.total} answered</span></div>
					</div>
				</li>
			{:else}
				{@const question = entry.question}
				{@const mine = said(question.id, $db.forecasts)}
				<li class="p-card">
					<div class="words">
						<div class="kind"><i class="fa-solid fa-chart-line" aria-hidden="true"></i><span>{settled(question) ? 'Forecast resolved' : 'Forecast'}</span><time datetime={entry.at}>{ago(entry.at)}</time></div>
						<h3><a href="/portal/forum/?tab=forecasts#{question.id}" title="Open this question on the forum">{question.title}</a></h3>
						{#if !settled(question)}
							<div class="by">{#if question.authorId}<Avatar peek small id={question.authorId} name={$peopleById.get(question.authorId)?.name ?? ''} /><Who id={question.authorId} fallback="A member" />{/if}<span>Closes {shortDay(question.closes)}</span></div>
							<ForecastControl {question} />
						{/if}
						<div class="acts">
							{#if settled(question)}
								<span class="answer" class:yes={question.outcome || !!question.ask}>{answerOf(question)}</span>
								{#if mine !== undefined}<span class="said">You said <strong class="p-num">{show(question.ask, mine)}</strong></span>{/if}
							{/if}
							<Heart on="question:{question.id}" />
						</div>
					</div>
				</li>
			{/if}
		{/each}
	</ul>
	<div class="end p-small p-muted" bind:this={end} role="status">
		{#if failed}Older events could not be loaded. <button type="button" class="p-link" title="Load older events" on:click={older}>Try again</button>
		{:else if more}Loading…
		{:else}{entries.length ? '' : 'Nothing here yet.'}{/if}
	</div>
</section>

<style>
	.feed { min-width: 0; container-type: inline-size; }
	h2 { margin: 0 0 12px; }
	ul { display: flex; flex-direction: column; gap: 12px; list-style: none; margin: 0; padding: 0; }
	li { min-width: 0; overflow: hidden; }
	.words { min-width: 0; padding: 14px 16px; }

	/* The same for every item: what it is and when, then its title. */
	.kind { display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 600; line-height: 1.35; color: var(--maia-accent); }
	.kind i { width: 16px; font-size: 13px; text-align: center; }
	.kind time { flex: none; margin-left: auto; font-size: 13px; font-weight: 400; color: var(--maia-muted); }
	/* Set like a post's title on the forum or a project's on its card. */
	h3 { margin: 4px 0 0; font-family: inherit; font-size: 16px; font-weight: 650; line-height: 1.4; letter-spacing: normal; text-transform: none; overflow-wrap: anywhere; }
	h3 a { color: inherit; transition: color 140ms ease; }
	h3 a:hover { color: var(--maia-accent); }
	.by { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 10px; margin-top: 4px; font-size: 13px; color: var(--maia-muted); }
	.count { display: inline-flex; align-items: center; gap: 6px; font-weight: 600; color: var(--maia-ink); }
	.count i { font-size: 11px; color: var(--maia-muted); }
	.by + :global(.update) { margin-top: 10px; }
	p { margin: 8px 0 0; max-width: 72ch; white-space: pre-line; overflow-wrap: anywhere; }
	.acts { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 16px; margin-top: 10px; }
	.out { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; line-height: 1; color: var(--maia-muted); transition: color 140ms ease; }
	.out:hover { color: var(--maia-accent); }

	/* Pictures run to the edge of the card: a photo across the top, a cover or a portrait down the side. */
	.art { position: relative; background: color-mix(in srgb, var(--maia-ink) 6%, transparent); }
	img { display: block; width: 100%; height: 100%; object-fit: cover; }
	.photo .art { aspect-ratio: 16 / 9; }
	.photo img { object-position: center 45%; }
	.beside { display: grid; grid-template-columns: minmax(0, 1fr) 170px; }
	.beside .art { order: 1; min-height: 150px; }
	/* Where there is room, a photo goes down the side too: across the top it would fill the screen. */
	@container (min-width: 560px) {
		.photo { display: grid; grid-template-columns: minmax(0, 1fr) 38%; }
		.photo .art { order: 1; aspect-ratio: auto; min-height: 180px; }
		.photo img { position: absolute; inset: 0; }
	}
	.beside img { position: absolute; inset: 0; object-position: center 25%; }

	.article { display: block; margin-top: 10px; padding: 10px 12px; border-radius: 4px; color: inherit; background: color-mix(in srgb, var(--maia-ink) 5%, transparent); transition: background-color 140ms ease; }
	.article:hover { background: color-mix(in srgb, var(--maia-accent) 12%, transparent); }
	.from { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 12px; font-size: 13px; color: var(--maia-muted); }
	.excerpt { display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
	.article .excerpt { margin-top: 6px; color: color-mix(in srgb, var(--maia-ink) 86%, transparent); }

	.answer { min-width: 48px; padding: 2px 10px; border-radius: 4px; font-size: 14px; font-weight: 600; text-align: center; color: var(--p-bad); background: color-mix(in srgb, currentColor 15%, transparent); }
	.answer.yes { color: var(--p-ok); }
	.said { font-size: 13px; color: var(--maia-muted); }
	.said strong { font-weight: 600; color: var(--maia-ink); }

	.end { padding: 28px 0 48px; text-align: center; }
	@media (max-width: 560px) {
		.beside { grid-template-columns: minmax(0, 1fr) 116px; }
		.beside .art { min-height: 150px; }
	}
</style>
