<script lang="ts">
	// People and Meetups share one sidebar entry, "Community": the directory, and one-on-ones
	// and pairings. These tabs switch between the two pages. Someone without the directory
	// (a fellow) only has Meetups, so sees no tabs.
	import { page } from '$app/stores';
	import { me } from '$lib/portal/store';
	import { can } from '$lib/portal/model';
	$: path = $page.url.pathname;
</script>

{#if can($me?.role, 'directory')}
	<nav class="p-tabs" aria-label="Community">
		<a href="/portal/people/" role="tab" aria-selected={path.startsWith('/portal/people/')}>Directory</a>
		<a href="/portal/meet/" role="tab" aria-selected={path.startsWith('/portal/meet/')}>Meetups</a>
	</nav>
{/if}
