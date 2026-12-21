<script lang="ts">
	// A summary that appears when the pointer rests on a name, a project or a cohort for a
	// second. It never takes focus or blocks a click, and goes when the pointer leaves, the
	// page scrolls or anything is pressed. Mouse only: touch and keyboard are left alone.
	import { onMount, tick } from 'svelte';
	import SlackLink from './SlackLink.svelte';
	import { afterNavigate } from '$app/navigation';
	import { cubicOut } from 'svelte/easing';
	import { db, peopleById } from '../store';
	import { profile } from '../profile';
	import { asking } from '../confirm';
	import { can, TERM } from '../model';
	import { activity, hours, lastWeeks, weekly } from '../activity';
	import { audience, contactOf } from '../projects';
	import { shortTerm } from '../history';
	import { WEEKDAYS, ago, clock, dayKey } from '../format';
	import ProfileBody from './ProfileBody.svelte';
	import Spark from './Spark.svelte';

	const WAIT = 1000;
	const WIDTH = 320;
	type Peek = { kind: 'person' | 'project' | 'cohort'; id: string };
	let peek: (Peek & { box: DOMRect }) | null = null;
	let card: HTMLElement;
	let place = { left: 0, top: 0, above: false };
	let timer: ReturnType<typeof setTimeout>;
	let over: Element | null = null;

	/** What an element previews, if anything. Menus, tabs and a page's own title are left out. */
	function target(from: EventTarget | null): { el: Element; peek: Peek } | null {
		const el = (from as Element | null)?.closest?.('[data-peek-person], a[href]');
		if (!el || el.closest('.p-side, .p-tabs, .p-peek, .p-panel, h1') || el.classList.contains('title')) return null;
		const personId = el.getAttribute('data-peek-person');
		if (personId) return { el, peek: { kind: 'person', id: personId } };
		const url = new URL((el as HTMLAnchorElement).href, location.href);
		const project = url.pathname.match(/^\/portal\/projects\/([^/]+)\/$/);
		// A link to the page you are on tells you nothing new.
		if (project && !url.searchParams.get('page') && url.pathname !== location.pathname) return { el, peek: { kind: 'project', id: decodeURIComponent(project[1]) } };
		const cohort = url.pathname === '/portal/aisf/' && url.searchParams.get('cohort');
		if (cohort) return { el, peek: { kind: 'cohort', id: cohort } };
		const who = ['/portal/activity/', '/portal/engagements/', '/portal/history/'].includes(url.pathname) && url.searchParams.get('who');
		return who ? { el, peek: { kind: 'person', id: who } } : null;
	}

	const close = () => {
		clearTimeout(timer);
		over = null;
		peek = null;
	};
	async function open(el: Element, next: Peek) {
		if ($profile || $asking || !document.contains(el)) return;
		peek = { ...next, box: el.getBoundingClientRect() };
		// The small tooltip gives way to the fuller card.
		document.querySelector('.portal .p-tip')?.classList.remove('on');
		await tick();
		if (!card || !peek) return;
		// Under the link when there is room, otherwise above it.
		const height = card.offsetHeight;
		const above = peek.box.bottom + 10 + height > innerHeight - 8 && peek.box.top - 10 - height > 8;
		place = { left: Math.max(8, Math.min(peek.box.left - 12, innerWidth - WIDTH - 8)), top: above ? peek.box.top - 10 - height : peek.box.bottom + 10, above };
	}

	onMount(() => {
		const enter = (event: PointerEvent) => {
			if (event.pointerType !== 'mouse') return;
			const found = target(event.target);
			if (found?.el === over) return;
			close();
			if (!found) return;
			over = found.el;
			timer = setTimeout(() => open(found.el, found.peek), WAIT);
		};
		const leave = (event: PointerEvent) => !event.relatedTarget && close();
		document.addEventListener('pointerover', enter, { passive: true });
		document.addEventListener('pointerout', leave, { passive: true });
		document.addEventListener('pointerdown', close, { passive: true });
		document.addEventListener('keydown', close, { passive: true });
		document.addEventListener('scroll', close, { passive: true, capture: true });
		return () => {
			close();
			document.removeEventListener('pointerover', enter);
			document.removeEventListener('pointerout', leave);
			document.removeEventListener('pointerdown', close);
			document.removeEventListener('keydown', close);
			document.removeEventListener('scroll', close, { capture: true });
		};
	});
	afterNavigate(close);

	// Rises a little out of the link it belongs to.
	function settle(_: Element, { above = false }) {
		const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
		return { duration: calm ? 0 : 220, easing: cubicOut, css: (t: number) => `opacity: ${t}; transform: translateY(${(1 - t) * (above ? 6 : -6)}px) scale(${0.97 + t * 0.03});` };
	}

	const term = shortTerm(TERM.label);
	const weeks = lastWeeks(8, dayKey(new Date()));
	$: person = peek?.kind === 'person' ? $peopleById.get(peek.id) : undefined;
	$: project = peek?.kind === 'project' ? $db.projects.find(p => p.id === peek!.id) : undefined;
	$: cohort = peek?.kind === 'cohort' ? $db.cohorts.find(c => c.id === peek!.id) : undefined;
	$: name = (id: string) => $peopleById.get(id)?.name ?? 'Someone';
	// A project: its log, week by week.
	$: entries = project ? activity($db, project) : [];
	$: fellows = cohort ? $db.people.filter(p => p.cohortId === cohort!.id).length : 0;
</script>

{#if peek && (person || project || cohort)}
	{#key peek.kind + peek.id}
		<div class="p-peek" class:above={place.above} role="tooltip" bind:this={card} style:left="{place.left}px" style:top="{place.top}px" style:width="{WIDTH}px" in:settle={{ above: place.above }}>
			{#if person}
				<ProfileBody {person} hover />
			{:else if project}
				<div class="head">
					<i class="{project.icon} mark" aria-hidden="true"></i>
					<div class="grow"><strong>{project.name}</strong><div class="p-small p-muted">{audience(project)}{project.status === 'closed' ? ', archived' : project.anyoneJoins ? ', anyone can join' : ''}</div></div>
				</div>
				{#if project.summary}<p class="text clamp">{project.summary}</p>{/if}
				<dl>
					{#if project.leadIds.length}<div><dt>{project.leadIds.length === 1 ? 'Lead' : 'Leads'}</dt><dd>{[contactOf(project), ...project.leadIds.filter(id => id !== contactOf(project))].map(id => name(id ?? '')).join(', ')}</dd></div>{/if}
					<div><dt>People</dt><dd>{project.leadIds.length + project.contributorIds.length}</dd></div>
					{#if project.facts?.slack}<div><dt>Slack</dt><dd><SlackLink name={project.facts.slack} id={project.facts.slackId} /></dd></div>{/if}
					{#if entries.length}<div><dt>Last logged</dt><dd>{name(entries[0].authorId).split(' ')[0]}: {entries[0].text} <span class="p-muted">{ago(entries[0].at)}</span></dd></div>{/if}
				</dl>
				<div class="foot"><Spark values={weekly(entries, weeks)} label="Hours logged" /><span class="p-num">{hours(entries)} h</span></div>
			{:else if cohort}
				<div class="head">
					<i class="fa-solid fa-comment-dots mark" aria-hidden="true"></i>
					<div class="grow"><strong>{cohort.id}</strong><div class="p-small p-muted">{cohort.track}, {term}</div></div>
				</div>
				<dl>
					<div><dt>Meets</dt><dd>{WEEKDAYS[cohort.day]}s at {clock(cohort.time)}{cohort.room ? `, ${cohort.room}` : ''}</dd></div>
					<div><dt>Facilitators</dt><dd>{cohort.facilitatorIds.map(name).join(', ')}</dd></div>
					<div><dt>Fellows</dt><dd>{fellows}</dd></div>
				</dl>
			{/if}
		</div>
	{/key}
{/if}

<style>
	/* Glass over the page, with a soft edge of the accent. It ignores the pointer, so it can never get in the way of a click. */
	.p-peek {
		position: fixed; z-index: 70; padding: 14px 16px; border-radius: 12px; pointer-events: none; font-size: 14px;
		border: 1px solid color-mix(in srgb, var(--maia-accent) 26%, var(--maia-border));
		background: color-mix(in srgb, var(--maia-card) 80%, transparent); backdrop-filter: blur(20px) saturate(1.7); -webkit-backdrop-filter: blur(20px) saturate(1.7);
		box-shadow: inset 0 1px 0 color-mix(in srgb, #fff 20%, transparent), 0 10px 30px rgba(0, 0, 0, 0.2), 0 0 0 4px color-mix(in srgb, var(--maia-accent) 7%, transparent);
		transform-origin: 24px 0;
	}
	.p-peek.above { transform-origin: 24px 100%; }
	.head { display: flex; align-items: flex-start; gap: 10px; }
	.grow { flex: 1; min-width: 0; line-height: 1.35; }
	.mark { color: var(--maia-accent); font-size: 15px; width: 28px; height: 28px; display: grid; place-items: center; border-radius: 7px; background: color-mix(in srgb, var(--maia-accent) 12%, transparent); flex: none; }
	.text { margin: 10px 0 0; line-height: 1.5; color: color-mix(in srgb, var(--maia-ink) 82%, transparent); }
	.clamp { display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
	dl { margin: 10px 0 0; display: flex; flex-direction: column; gap: 5px; }
	dl:empty { display: none; }
	dl > div { display: grid; grid-template-columns: 92px minmax(0, 1fr); gap: 10px; }
	dt { font-size: 12.5px; color: var(--maia-muted); padding-top: 1px; }
	dd { margin: 0; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; }
	.foot { display: flex; align-items: flex-end; justify-content: space-between; margin-top: 12px; padding-top: 10px; border-top: 1px solid color-mix(in srgb, var(--maia-ink) 9%, transparent); color: var(--maia-muted); }
</style>
