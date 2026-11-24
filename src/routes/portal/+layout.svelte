<script lang="ts">
	import '$lib/portal/portal.css';
	import { page } from '$app/stores';
	import { afterNavigate, goto } from '$app/navigation';
	import { onMount } from 'svelte';
	import { connect, live, me, refresh, resetDemo, signOut, syncError } from '$lib/portal/store';
	import { can } from '$lib/portal/model';
	import { theme, toggleTheme } from '$lib/stores/theme';
	import Avatar from '$lib/portal/components/Avatar.svelte';
	import RoleTag from '$lib/portal/components/RoleTag.svelte';

	export let data;
	// With a portal database the server sends this person's data; without one the demo data stays.
	if (data.portal) connect(data.portal);
	onMount(() => {
		// Pick up other people's changes when the tab is looked at again.
		const check = () => document.visibilityState === 'visible' && refresh();
		document.addEventListener('visibilitychange', check);
		return () => document.removeEventListener('visibilitychange', check);
	});

	$: onLogin = $page.route.id === '/portal/login';
	$: if (!$me && !onLogin) goto('/portal/login/', { replaceState: true });

	// `phone` marks the sections that sit in the phone tab bar; the rest open from More.
	$: jobs = can($me?.role, 'jobs');
	$: nav = [
		{ href: '/portal/', label: 'Dashboard', short: 'Home', icon: 'fa-solid fa-house', phone: true },
		{ href: '/portal/events/', label: 'Events', icon: 'fa-solid fa-calendar-days', phone: true },
		{ href: '/portal/attendance/', label: 'Attendance', icon: 'fa-solid fa-list-check' },
		{ href: '/portal/forum/', label: 'Forum', icon: 'fa-solid fa-comments', phone: true },
		{ href: '/portal/forecasts/', label: 'Forecasts', icon: 'fa-solid fa-chart-line' },
		{ href: '/portal/aisf/', label: 'AISF', icon: 'fa-solid fa-graduation-cap', phone: !jobs },
		...(jobs ? [{ href: '/portal/jobs/', label: 'Job board', short: 'Jobs', icon: 'fa-solid fa-clipboard-list', phone: true }] : []),
		{ href: '/portal/meet/', label: 'One-on-ones', short: '1:1s', icon: 'fa-solid fa-mug-hot', phone: true },
		...(can($me?.role, 'directory') ? [{ href: '/portal/people/', label: 'People', icon: 'fa-solid fa-user-group' }] : []),
		{ href: '/portal/handbook/', label: 'Handbook', icon: 'fa-solid fa-book' }
	] as { href: string; label: string; short?: string; icon: string; phone?: boolean }[];
	let more = false;
	afterNavigate(() => (more = false));
	$: moreActive = nav.some(item => !item.phone && current(item.href, $page.url.pathname));
	const current = (href: string, path: string) => (href === '/portal/' ? path === href : path.startsWith(href));

	async function leave() {
		await signOut();
		goto('/portal/login/');
	}
</script>

<svelte:head>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="portal">
	{#if onLogin}
		<slot />
	{:else if $me}
		<div class="p-shell">
			<aside class="p-side">
				<a class="p-brand" href="/" title="Back to mitaialignment.org">
					<img
						src={$theme === 'dark' ? '/images/brand/maia-horizontal-size-5-dark-transparent.svg' : '/images/brand/maia-horizontal-size-5-light-transparent.svg'}
						alt="MAIA"
					/>
				</a>
				<nav class="p-nav" class:more aria-label="Portal">
					{#each nav as item}
						<a href={item.href} class:extra={!item.phone} aria-current={current(item.href, $page.url.pathname) ? 'page' : undefined} title={item.label}>
							<i class={item.icon} aria-hidden="true"></i><span class="long">{item.label}</span><span class="short">{item.short ?? item.label}</span>
						</a>
					{/each}
					<button type="button" class="more-toggle" aria-expanded={more} class:active={moreActive || more} on:click={() => (more = !more)}>
						<i class="fa-solid fa-ellipsis" aria-hidden="true"></i><span>More</span>
					</button>
				</nav>
				<div class="p-side-foot">
					{#if !$live}
						<p class="p-demo">
							Prototype with example data saved in this browser.
							<button type="button" on:click={resetDemo}>Reset</button>
						</p>
					{/if}
					<a class="p-user" href="/portal/account/" title="Your account">
						<Avatar name={$me.name} />
						<span><strong>{$me.name}</strong><span class="p-small p-muted"><RoleTag role={$me.role} /></span></span>
					</a>
					<div class="p-row">
						<button type="button" class="p-btn quiet" on:click={toggleTheme} aria-label="Switch theme">
							<i class="fa-solid {$theme === 'dark' ? 'fa-sun' : 'fa-moon'}" aria-hidden="true"></i>
						</button>
						<button type="button" class="p-btn quiet signout" on:click={leave}>Sign out</button>
					</div>
				</div>
			</aside>
			<main class="p-main">
				{#if $syncError}
					<p class="p-sync" role="alert">{$syncError} <button type="button" class="p-link" on:click={() => syncError.set('')}>Dismiss</button></p>
				{/if}
				<slot />
			</main>
		</div>
	{/if}
</div>
