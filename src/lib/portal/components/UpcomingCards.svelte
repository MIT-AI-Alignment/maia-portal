<script lang="ts">
	// The events still to come, at the top of Home: a card each, with its picture, when and where it is, how many have signed
	// up and the way to sign up. One by itself lies on its side and fills the row.
	import Heart from './Heart.svelte';
	import { dayNumber, day, monthShort, time } from '../format';
	import { rsvpHost } from '../events';
	import { AUDIENCE_LABEL } from '../schedule';
	import EventRow from './EventRow.svelte';
	import type { FeedEntry } from '../feed';
	import type { PortalEvent } from '../model';

	export let entries: Extract<FeedEntry, { kind: 'event' }>[];
	/** The same events in full, for registering here for one with no page of its own. */
	export let events: PortalEvent[];

	/** Pictures that did not load are left out. */
	let broken = new Set<string>();
	const ICONS: [RegExp, string][] = [[/speaker|talk/i, 'fa-microphone'], [/social|dinner/i, 'fa-champagne-glasses'], [/meeting/i, 'fa-users'], [/aisf|session|reading/i, 'fa-book-open']];
	const iconOf = (label: string) => ICONS.find(([test]) => test.test(label))?.[1] ?? 'fa-calendar';
	const place = (location = '') => (/^tb[dac]$/i.test(location.trim()) ? '' : location.split(/,|\s*\(/)[0]);
</script>

<ul class:one={entries.length === 1} class:two={entries.length === 2 || entries.length === 4}>
	{#each entries as { event, label, id, at } (id)}
		{@const host = rsvpHost(event.url)}
		{@const full = events.find(one => one.id === event.id)}
		{@const image = broken.has(id) ? undefined : event.image}
		<li>
			<div class="art" class:plain={!image}>
				{#if image}<img src={image.src} alt={image.alt} on:error={() => (broken = new Set([...broken, id]))} />{:else}<i class="fa-solid {iconOf(label)}" aria-hidden="true"></i>{/if}
				<span class="stamp" aria-hidden="true"><span>{monthShort(at)}</span><strong>{dayNumber(at)}</strong></span>
			</div>
			<div class="words">
				<span class="kind">{label}{#if full && full.audience !== 'everyone' && full.source !== 'aisf'}<span class="who">{AUDIENCE_LABEL[full.audience]}</span>{/if}</span>
				<h3>{#if event.url}<a href={event.url} target="_blank" rel="noopener">{event.title}</a>{:else}{event.title}{/if}</h3>
				<p>{[day(at), time(at)].filter(Boolean).join(', ')}{#if place(event.location)}<br />{place(event.location)}{/if}</p>
				<div class="acts">
					{#if host}<a class="p-btn primary small" href={event.url} target="_blank" rel="noopener" title="Open {event.title} on {host}">RSVP on {host}</a>
					{:else if full?.source === 'portal'}<div class="here"><EventRow event={full} lead="none" titled={false} detailed={false} compact /></div>{/if}
					{#if event.going}<span class="going">{event.going} signed up</span>{/if}
					{#if label !== 'Your cohort'}<Heart on="event:{event.id}" />{/if}
				</div>
			</div>
		</li>
	{/each}
</ul>

<style>
	ul { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; margin: 0; padding: 0; list-style: none; }
	.two { grid-template-columns: repeat(2, minmax(0, 1fr)); }
	.two .art { aspect-ratio: 16 / 9; }
	li { display: flex; flex-direction: column; min-width: 0; overflow: hidden; border: 1px solid var(--maia-border); border-radius: 14px; background: var(--maia-card); }
	.art { position: relative; aspect-ratio: 3 / 2; background: color-mix(in srgb, var(--maia-ink) 6%, transparent); }
	img { position: absolute; inset: 0; display: block; width: 100%; height: 100%; object-fit: cover; object-position: center 30%; }
	.plain { display: flex; align-items: center; justify-content: center; font-size: 34px; color: var(--maia-accent); background: linear-gradient(140deg, color-mix(in srgb, var(--maia-action) 38%, var(--maia-card)), color-mix(in srgb, var(--maia-action) 8%, var(--maia-card))); }
	.stamp { position: absolute; top: 12px; left: 12px; display: flex; flex-direction: column; align-items: center; min-width: 44px; padding: 6px 8px; border-radius: 9px; color: #17101f; background: #fff; line-height: 1.05; }
	.stamp span { font-size: 11px; }
	.stamp strong { font-size: 19px; font-weight: 700; font-variant-numeric: tabular-nums; }
	.words { display: flex; flex: 1; flex-direction: column; padding: 14px 16px 16px; }
	.kind { font-size: 13px; font-weight: 600; color: var(--maia-accent); }
	.who { margin-left: 8px; font-weight: 400; color: var(--maia-muted); }
	.here { flex: 1 0 100%; min-width: 0; }
	.here :global(.event) { padding: 0; }
	h3 { margin: 2px 0 0; font-size: 19px; font-weight: 600; line-height: 1.25; letter-spacing: -0.01em; text-transform: none; overflow-wrap: anywhere; }
	h3 a { color: inherit; transition: color 140ms ease; }
	h3 a:hover { color: var(--maia-accent); }
	p { margin: 6px 0 14px; font-size: 14px; line-height: 1.5; color: var(--maia-muted); }
	.acts { display: flex; align-items: center; flex-wrap: wrap; gap: 10px 14px; margin-top: auto; }
	.going { font-size: 14px; font-weight: 600; }

	.one li { display: grid; grid-template-columns: minmax(0, 11fr) minmax(0, 10fr); }
	.one .art { aspect-ratio: auto; min-height: 250px; }
	.one .words { justify-content: center; padding: 24px; }
	.one h3 { font-size: 24px; }
	.one .acts { margin-top: 4px; }
	@media (max-width: 640px) {
		ul, .two { grid-template-columns: minmax(0, 1fr); }
		.one li { display: flex; }
		.one .art { min-height: 0; aspect-ratio: 16 / 9; }
		.art { aspect-ratio: 16 / 9; }
		.one .words { padding: 14px 16px 16px; }
		.one h3 { font-size: 21px; }
	}
</style>
