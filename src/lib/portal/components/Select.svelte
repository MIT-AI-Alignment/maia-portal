<script lang="ts">
	// The portal's dropdown: a button that opens the site's own list, in place of the
	// operating system's menu. Works with the keyboard (arrows, Enter, Escape, typing a
	// letter). `multiple` keeps the list open and ticks each choice; `searchable` adds a
	// filter box for long lists. An option with `personId` shows that person's photo, and
	// `detail` at the end of the row, to tell people apart (pickPeople.ts makes these).
	import { createEventDispatcher, tick } from 'svelte';
	import Avatar from './Avatar.svelte';

	type Value = string | number;
	type Option = { value: Value; label: string; disabled?: boolean; personId?: string; detail?: string };

	export let options: Option[];
	export let value: Value | Value[] = '';
	export let label = '';
	export let placeholder = 'Choose';
	export let multiple = false;
	export let searchable = false;
	/** What goes between several choices on the closed button. */
	export let joiner = ', ';
	export let small = false;
	/** Extra class on the button, for colouring by the chosen value. */
	export let tone = '';

	const dispatch = createEventDispatcher<{ change: Value | Value[] }>();
	let open = false;
	let active = -1;
	let query = '';
	let button: HTMLButtonElement;
	let panel: HTMLDivElement;
	let place = '';

	$: chosen = Array.isArray(value) ? value : [value];
	$: shown = query.trim() ? options.filter(o => o.label.toLowerCase().includes(query.trim().toLowerCase())) : options;
	$: picked = options.filter(o => chosen.includes(o.value));
	$: text = picked.length ? picked.map(o => o.label).join(joiner) : placeholder;
	$: face = !multiple && picked[0]?.personId ? picked[0] : undefined;

	function position() {
		const box = button.getBoundingClientRect();
		const below = innerHeight - box.bottom;
		// Fixed to the viewport so tables and cards cannot clip it; opens upward near the bottom edge.
		const left = Math.min(box.left, innerWidth - 248);
		place = `left:${left}px;min-width:${box.width}px;max-width:min(360px, ${innerWidth - left - 8}px);` +
			(below < 260 && box.top > below ? `bottom:${innerHeight - box.top + 4}px;max-height:${Math.min(320, box.top - 16)}px` : `top:${box.bottom + 4}px;max-height:${Math.min(320, below - 16)}px`);
	}
	async function show() {
		position();
		query = '';
		active = Math.max(0, options.findIndex(o => chosen.includes(o.value)));
		open = true;
		await tick();
		(panel.querySelector('input') ?? panel).focus();
		panel.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
	}
	function close(refocus = false) {
		if (!open) return;
		open = false;
		if (refocus) button.focus();
	}
	function pick(option: Option) {
		if (option.disabled) return;
		if (multiple) {
			const list = Array.isArray(value) ? value : [];
			value = list.includes(option.value) ? list.filter(item => item !== option.value) : [...list, option.value];
			dispatch('change', value);
			// A choice can change what is above the button, such as an error going away.
			tick().then(() => { if (open) position(); });
		} else {
			value = option.value;
			dispatch('change', value);
			close(true);
		}
	}
	function keys(event: KeyboardEvent) {
		const move = (step: number) => {
			event.preventDefault();
			for (let i = 0, next = active; i < shown.length; i += 1) {
				next = (next + step + shown.length) % shown.length;
				if (!shown[next].disabled) { active = next; break; }
			}
			panel.querySelectorAll('[role="option"]')[active]?.scrollIntoView({ block: 'nearest' });
		};
		if (event.key === 'ArrowDown') move(1);
		else if (event.key === 'ArrowUp') move(-1);
		else if (event.key === 'Enter' || (event.key === ' ' && !searchable)) { event.preventDefault(); if (shown[active]) pick(shown[active]); }
		else if (event.key === 'Escape') { event.preventDefault(); close(true); }
		else if (event.key === 'Tab') close();
		else if (!searchable && event.key.length === 1) {
			const found = shown.findIndex(o => o.label.toLowerCase().startsWith(event.key.toLowerCase()));
			if (found >= 0) active = found;
		}
	}
	// The list is moved to the portal's root: cards are blurred glass, and a blurred
	// ancestor would otherwise trap a fixed-position child inside itself.
	function lift(node: HTMLElement) {
		(button.closest('.portal') ?? document.body).appendChild(node);
		return { destroy: () => node.remove() };
	}
	const outsideScroll = (event: Event) => {
		if (!panel?.contains(event.target as Node)) close();
	};
	const outside = (event: Event) => {
		if (open && !panel?.contains(event.target as Node) && !button.contains(event.target as Node)) close();
	};
</script>

<svelte:window on:pointerdown={outside} on:resize={() => close()} on:scroll|capture={outsideScroll} />

<button
	bind:this={button} type="button" class="p-input p-select {tone}" class:small class:empty={!picked.length}
	aria-haspopup="listbox" aria-expanded={open} aria-label={label ? `${label}: ${text}${face?.detail ? `, ${face.detail}` : ''}` : undefined}
	on:click={() => (open ? close() : show())}
	on:keydown={event => { if (!open && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) { event.preventDefault(); show(); } }}
>
	{#if face}
		<span class="person"><Avatar small name={face.label} id={face.personId} /><span class="text">{face.label}</span>{#if face.detail}<span class="p-small p-muted detail">{face.detail}</span>{/if}</span>
	{:else}<span class="text">{text}</span>{/if}
	<i class="fa-solid fa-chevron-down" aria-hidden="true"></i>
</button>

{#if open}
	<!-- svelte-ignore a11y-no-static-element-interactions -->
	<div class="p-menu" use:lift bind:this={panel} style={place} tabindex="-1" on:keydown={keys}>
		{#if searchable}<input class="p-input" type="search" bind:value={query} on:input={() => (active = 0)} placeholder="Search" aria-label="Search {label}" />{/if}
		<ul role="listbox" aria-label={label} aria-multiselectable={multiple}>
			{#each shown as option, index (option.value)}
				<!-- svelte-ignore a11y-click-events-have-key-events -->
				<li
					role="option" aria-selected={chosen.includes(option.value)} aria-disabled={option.disabled}
					class:active={index === active} on:click={() => pick(option)} on:pointermove={() => (active = index)}
				>
					{#if option.personId}
						<span class="person"><Avatar small name={option.label} id={option.personId} /><span class="text">{option.label}</span>{#if option.detail}<span class="p-small p-muted detail">{option.detail}</span>{/if}</span>
					{:else}<span>{option.label}</span>{/if}
					{#if chosen.includes(option.value)}<i class="fa-solid fa-check" aria-hidden="true"></i>{/if}
				</li>
			{:else}
				<li class="none">Nothing matches.</li>
			{/each}
		</ul>
	</div>
{/if}

<style>
	.person { display: flex; flex: 1; align-items: center; gap: 10px; min-width: 0; }
	.person .text { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.detail { flex: none; max-width: 60%; margin-left: auto; padding-left: 6px; font-weight: 400; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
