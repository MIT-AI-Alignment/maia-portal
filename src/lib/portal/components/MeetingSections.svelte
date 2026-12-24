<script context="module" lang="ts">
	export type SectionDraft = { id?: string; name: string; place: string; room: string; capacity: number | null };
	export const newSection = (): SectionDraft => ({ name: '', place: 'office', room: '', capacity: null });
</script>

<script lang="ts">
	// Where a member meeting meets: one row for each place, which people sign up for. The room is asked only on campus.
	import Select from './Select.svelte';
	import { PLACES } from '../model';

	export let sections: SectionDraft[];
	$: rooms = sections.some(item => item.place === 'campus');
</script>

<div class="box">
<ul>
	<li class="heads" class:campus={rooms} aria-hidden="true"><span>Name</span><span>Place</span>{#if rooms}<span>Room</span>{/if}<span>Seats</span><span></span></li>
	{#each sections as item, index}
		<li class:campus={item.place === 'campus'}>
			<input class="p-input" bind:value={item.name} aria-label="Name" title="What people see when they pick this one, for example Office or Campus" maxlength="60" required />
			<Select small bind:value={item.place} label="Where it meets" options={Object.entries(PLACES).map(([value, label]) => ({ value, label }))} />
			{#if item.place === 'campus'}<input class="p-input" bind:value={item.room} aria-label="Room" placeholder="Room" title="The room on campus, for example 4-149" maxlength="80" />{/if}
			<input class="p-input seats" type="number" min="1" max="500" bind:value={item.capacity} aria-label="Seats" placeholder="Seats" title="How many seats. Leave empty for no limit." />
			<button type="button" class="drop" aria-label="Remove this place" title="Remove this place" disabled={sections.length === 1} on:click={() => (sections = sections.filter((_, at) => at !== index))}><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
		</li>
	{/each}
</ul>
<div><button type="button" class="p-btn small" title="For the same meeting held in two places, for example the office and campus" on:click={() => (sections = [...sections, newSection()])}>Add another place</button></div>
</div>

<style>
	.box { container-type: inline-size; }
	ul { list-style: none; margin: 0 0 8px; padding: 0; display: flex; flex-direction: column; gap: 6px; }
	li { display: grid; grid-template-columns: minmax(0, 1fr) 168px 70px 28px; gap: 6px; align-items: center; }
	li.campus { grid-template-columns: minmax(0, 1fr) 168px minmax(0, 1fr) 70px 28px; }
	.heads { font-size: 12px; color: var(--maia-muted); }
	.heads span { padding-left: 2px; }
	.p-input { min-height: 32px; padding: 4px 8px; }
	.drop { width: 28px; height: 28px; border-radius: var(--p-radius); color: var(--maia-muted); }
	.drop:hover:not(:disabled) { background: var(--p-hover); color: var(--p-bad); }
	.drop:disabled { opacity: 0.3; }
	@container (max-width: 500px) { .heads { display: none; } li, li.campus { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 28px; } .drop { grid-area: 1 / 3; } }
</style>
