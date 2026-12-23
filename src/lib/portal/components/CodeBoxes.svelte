<script lang="ts">
	// A six-digit code, one digit to a box. Typing moves on to the next box, Backspace
	// goes back, and a pasted or autofilled code fills them all.
	import { createEventDispatcher } from 'svelte';

	export let value = '';
	export let label = '6-digit code';
	const LENGTH = 6;
	const dispatch = createEventDispatcher<{ complete: string }>();
	let boxes: HTMLInputElement[] = [];
	$: digits = Array.from({ length: LENGTH }, (_, index) => value[index] ?? '');
	// A code that was cleared (a wrong one) is typed again from the first box.
	$: if (!value && boxes.includes(document.activeElement as HTMLInputElement)) boxes[0]?.focus();

	function put(text: string, from: number) {
		const typed = text.replace(/\D/g, '');
		const next = (value.slice(0, from) + typed + value.slice(from + typed.length)).slice(0, LENGTH);
		value = next;
		boxes[Math.min(from + typed.length, LENGTH - 1)]?.focus();
		if (next.length === LENGTH) dispatch('complete', next);
	}

	function typed(event: Event, index: number) {
		const box = event.currentTarget as HTMLInputElement;
		const text = box.value;
		// The box shows the stored digit, whatever was typed over it.
		box.value = digits[index];
		// A whole code landing in one box (autofill, paste) starts from the first.
		put(text, text.replace(/\D/g, '').length > 1 ? 0 : index);
	}

	function key(event: KeyboardEvent, index: number) {
		if (event.key === 'Backspace') {
			event.preventDefault();
			const at = digits[index] ? index : Math.max(index - 1, 0);
			value = value.slice(0, at);
			boxes[at]?.focus();
		} else if (event.key === 'ArrowLeft') boxes[index - 1]?.focus();
		else if (event.key === 'ArrowRight') boxes[index + 1]?.focus();
	}

	function pasted(event: ClipboardEvent) {
		event.preventDefault();
		put(event.clipboardData?.getData('text') ?? '', 0);
	}
</script>

<div class="boxes" role="group" aria-label={label}>
	{#each digits as digit, index}
		<input
			bind:this={boxes[index]}
			class="box"
			class:filled={digit}
			value={digit}
			inputmode="numeric"
			autocomplete={index === 0 ? 'one-time-code' : 'off'}
			aria-label="Digit {index + 1} of {LENGTH}"
			on:input={event => typed(event, index)}
			on:keydown={event => key(event, index)}
			on:paste={pasted}
			on:focus={event => event.currentTarget.select()}
		/>
	{/each}
</div>

<style>
	.boxes { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 8px; }
	.box {
		width: 100%; height: 52px; padding: 0; text-align: center;
		border: 1px solid var(--maia-border); border-radius: var(--p-radius);
		background: var(--maia-canvas); color: var(--maia-ink);
		font: inherit; font-size: 22px; font-weight: 600; font-variant-numeric: tabular-nums;
		transition: border-color 120ms ease;
	}
	.box.filled { border-color: color-mix(in srgb, var(--maia-ink) 35%, var(--maia-border)); }
	.box:focus { outline: 2px solid var(--maia-accent); outline-offset: 1px; border-color: var(--maia-accent); }
</style>
