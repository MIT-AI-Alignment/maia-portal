<script lang="ts">
	// MAIA's section icons: plain objects in one colour, a light fill with a firmer one for the main
	// part, and a single cyan detail. Decorative, so hidden from screen readers.
	export let name: 'members' | 'aisf' | 'hermes' | 'chat' | 'orgs' | 'events' | 'research';
	export let size = 56;
</script>

<svg class="spot" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
	{#if name === 'members'}
		<!-- Three people, one in front. -->
		<circle cx="14" cy="20" r="6" class="soft" />
		<path class="soft" d="M3 44 a11 11 0 0 1 22 0 Z" />
		<circle cx="50" cy="20" r="6" class="soft" />
		<path class="soft" d="M39 44 a11 11 0 0 1 22 0 Z" />
		<circle cx="32" cy="28" r="8" class="firm" />
		<path class="firm" d="M16 57 a16 14 0 0 1 32 0 Z" />
		<path class="cyan-line" d="M32 6 v8 M28 10 h8" />
	{:else if name === 'aisf'}
		<!-- An open book with a ribbon marking the place. -->
		<path class="soft" d="M5 50 C15 45 24 45 32 50 V18 C24 13 15 13 5 18 Z" />
		<path class="firm" d="M59 50 C49 45 40 45 32 50 V18 C40 13 49 13 59 18 Z" />
		<path class="line" d="M11 26 C16 24 21 24 26 26 M11 33 C16 31 21 31 26 33 M11 40 C16 38 21 38 26 40" />
		<path class="cyan" d="M44 15 V31 L47.5 28 L51 31 V15.5 C48.6 15 46.3 14.9 44 15 Z" />
	{:else if name === 'hermes'}
		<!-- A flask, part full. -->
		<path class="soft" d="M27 9 V25 L13.5 49.5 A4.5 4.5 0 0 0 17.4 56 H46.6 A4.5 4.5 0 0 0 50.5 49.5 L37 25 V9 Z" />
		<path class="cyan" d="M19.5 40 H44.5 L50.5 49.5 A4.5 4.5 0 0 1 46.6 56 H17.4 A4.5 4.5 0 0 1 13.5 49.5 Z" />
		<path class="line" d="M23 9 H41" />
		<circle cx="29" cy="33" r="2.2" class="line" />
		<circle cx="35" cy="28" r="1.5" class="line" />
	{:else if name === 'chat'}
		<!-- Two speech bubbles. -->
		<path class="soft" d="M9 10 H39 a5 5 0 0 1 5 5 V30 a5 5 0 0 1 -5 5 H21 L13 42 V35 H9 a5 5 0 0 1 -5 -5 V15 a5 5 0 0 1 5 -5 Z" />
		<path class="firm" d="M27 26 H55 a5 5 0 0 1 5 5 V45 a5 5 0 0 1 -5 5 H52 V57 L44 50 H27 a5 5 0 0 1 -5 -5 V31 a5 5 0 0 1 5 -5 Z" />
		<path class="cyan-dots" d="M33 38 h0.01 M41.5 38 h0.01 M50 38 h0.01" />
	{:else if name === 'orgs'}
		<!-- A building with a pediment and columns. -->
		<path class="firm" d="M7 22 L32 8 L57 22 Z" />
		<circle cx="32" cy="16.5" r="3" class="cyan" />
		<rect x="9" y="22" width="46" height="5" rx="1" class="soft" />
		{#each [14, 24.5, 35.5, 46] as x}<rect x={x} y="29" width="4" height="19" rx="1" class="soft" />{/each}
		<rect x="9" y="50" width="46" height="4" rx="1" class="soft" />
		<rect x="6" y="54" width="52" height="4" rx="1" class="firm" />
	{:else if name === 'events'}
		<!-- A microphone on a stand. -->
		<rect x="25" y="7" width="14" height="25" rx="7" class="firm" />
		<path class="line" d="M19 25 a13 13 0 0 0 26 0 M32 38 V50 M22 54 H42" />
		<path class="cyan-line" d="M14 12 q-5 8 0 16 M50 12 q5 8 0 16" />
	{:else}
		<!-- A paper, and a lens over it. -->
		<path class="soft" d="M11 6 H36 L46 16 V54 a3 3 0 0 1 -3 3 H11 a3 3 0 0 1 -3 -3 V9 a3 3 0 0 1 3 -3 Z" />
		<path class="line" d="M36 6 V16 H46 M15 22 H33 M15 29 H37 M15 36 H27" />
		<circle cx="42" cy="42" r="10" class="cyan" />
		<path class="heavy" d="M49.5 49.5 L58 58" />
	{/if}
</svg>

<style>
	.spot { display: inline-block; flex: none; overflow: visible; }
	.spot :global(*) { stroke-linecap: round; stroke-linejoin: round; }
	/* Fills are mixed with the page colour, so a shape in front hides the one behind it. */
	.soft { fill: color-mix(in srgb, var(--maia-accent) 16%, var(--maia-canvas)); stroke: var(--maia-accent); stroke-width: 1.75; }
	.firm { fill: color-mix(in srgb, var(--maia-accent) 42%, var(--maia-canvas)); stroke: var(--maia-accent); stroke-width: 1.75; }
	.line { fill: none; stroke: var(--maia-accent); stroke-width: 1.75; }
	.heavy { fill: none; stroke: var(--maia-accent); stroke-width: 5; }
	.cyan { fill: color-mix(in srgb, #3dc0f5 45%, var(--maia-canvas)); stroke: #3dc0f5; stroke-width: 1.75; }
	.cyan-line { fill: none; stroke: #3dc0f5; stroke-width: 2.5; }
	.cyan-dots { fill: none; stroke: #3dc0f5; stroke-width: 4.5; }
	:global(html:not(.dark)) .cyan { stroke: #1d86b5; fill: color-mix(in srgb, #1d86b5 30%, var(--maia-canvas)); }
	:global(html:not(.dark)) :is(.cyan-line, .cyan-dots) { stroke: #1d86b5; }
</style>
