<script lang="ts">
	// Checking people in with the camera: point it at someone's personal QR code (MyCode.svelte)
	// and they are checked in, with their name shown in green. Someone who is not part of this
	// session can be let in with one tap. Names can always be picked by hand instead.
	import { overPage } from '../overPage';
	import { createEventDispatcher, onDestroy, onMount } from 'svelte';
	import { live } from '$lib/portal/store';
	import { pickPeople } from '$lib/portal/pickPeople';
	import type { Person } from '$lib/portal/model';
	import { DEMO_SECRET, readCode } from '$lib/portal/qr';
	import { feel } from '$lib/portal/native';

	/** What is being checked in to, e.g. "G01, week 3". */
	export let title: string;
	/** The people who belong to this session. */
	export let expected: { id: string; name: string }[];
	/** Everyone who could be let in by hand. */
	export let everyone: Person[];
	/** Who is checked in already. */
	export let present: Set<string>;
	/** Checks someone in. `belongs` is false for someone let in who is not part of the session. */
	export let checkIn: (personId: string, belongs: boolean) => void;

	const dispatch = createEventDispatcher<{ close: void }>();
	const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

	let video: HTMLVideoElement;
	let stream: MediaStream | null = null;
	let camera: 'starting' | 'on' | 'off' = 'starting';
	let frame = 0;
	let busy = false;
	let last = { text: '', at: 0 };
	/** What the last scan found, shown over the camera. */
	type Result = { kind: 'in' | 'again' | 'outside' | 'unknown'; id?: string; name?: string };
	let result: Result | null = null;
	let clear: ReturnType<typeof setTimeout> | undefined;
	let search = '';

	$: byId = new Map(everyone.map(p => [p.id, p]));
	$: belongs = new Set(expected.map(p => p.id));
	$: here = expected.filter(p => present.has(p.id)).length;
	$: guests = [...present].filter(id => !belongs.has(id) && byId.has(id)).map(id => byId.get(id)!);
	$: options = pickPeople(everyone);
	$: matches = search.trim()
		? options.filter(p => p.label.toLowerCase().includes(search.trim().toLowerCase())).sort((a, b) => Number(belongs.has(b.value)) - Number(belongs.has(a.value)) || a.label.localeCompare(b.label)).slice(0, 8)
		: [];

	function show(next: Result, ms = 1800) {
		clearTimeout(clear);
		result = next;
		// A visitor waits for a decision; everything else clears by itself.
		if (next.kind !== 'outside') clear = setTimeout(() => (result = null), ms);
	}

	function admit(id: string) {
		const person = byId.get(id);
		if (!person) return show({ kind: 'unknown' }, 1400);
		if (present.has(id)) return show({ kind: 'again', id, name: person.name }, 1400);
		if (!belongs.has(id)) return show({ kind: 'outside', id, name: person.name });
		checkIn(id, true);
		feel('ok');
		show({ kind: 'in', id, name: person.name });
	}

	function letIn(id: string) {
		const person = byId.get(id);
		if (!person) return;
		checkIn(id, belongs.has(id));
		feel('ok');
		show({ kind: 'in', id, name: person.name });
		search = '';
	}

	async function personFrom(code: string): Promise<string | null> {
		if (!$live) return readCode(DEMO_SECRET, code);
		const response = await fetch('/portal/api/scan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code }) });
		return response.ok ? ((await response.json()) as { personId: string | null }).personId : null;
	}

	onMount(async () => {
		const { default: jsQR } = await import('jsqr');
		try {
			stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
		} catch {
			camera = 'off';
			return;
		}
		video.srcObject = stream;
		await video.play().catch(() => undefined);
		camera = 'on';
		const canvas = document.createElement('canvas');
		const context = canvas.getContext('2d', { willReadFrequently: true })!;
		let previous = 0;
		const tick = async (time: number) => {
			frame = requestAnimationFrame(tick);
			// About eight looks a second is plenty, and leaves the phone cool.
			if (busy || time - previous < 120 || video.readyState < 2 || (result && result.kind === 'outside')) return;
			previous = time;
			const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
			canvas.width = Math.round(video.videoWidth * scale);
			canvas.height = Math.round(video.videoHeight * scale);
			context.drawImage(video, 0, 0, canvas.width, canvas.height);
			const found = jsQR(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, { inversionAttempts: 'dontInvert' });
			if (!found?.data) return;
			// The same code held in front of the camera counts once.
			if (found.data === last.text && Date.now() - last.at < 4000) return;
			last = { text: found.data, at: Date.now() };
			busy = true;
			const id = await personFrom(found.data).catch(() => null);
			busy = false;
			if (id) admit(id);
			else show({ kind: 'unknown' }, 1400);
		};
		frame = requestAnimationFrame(tick);
	});

	onDestroy(() => {
		cancelAnimationFrame(frame);
		clearTimeout(clear);
		stream?.getTracks().forEach(track => track.stop());
	});

	const keys = (event: KeyboardEvent) => event.key === 'Escape' && dispatch('close');
</script>

<svelte:window on:keydown={keys} />

<div class="sheet" use:overPage>
	<div class="scanner" role="dialog" aria-modal="true" aria-label="Check people in: {title}">
		<header>
			<div>
				<h2>Check in</h2>
				<span class="p-small p-muted">{title}</span>
			</div>
			<button type="button" class="p-btn" title="Stop the camera and go back" on:click={() => dispatch('close')}>Done</button>
		</header>

		<div class="body">
			<div class="camera">
				<!-- svelte-ignore a11y-media-has-caption -->
				<video bind:this={video} playsinline muted class:hidden={camera !== 'on'}></video>
				{#if camera === 'starting'}
					<p class="p-muted placeholder">Starting the camera…</p>
				{:else if camera === 'off'}
					<p class="p-muted placeholder">The camera is not available here. Check people in by name instead.</p>
				{:else}
					<div class="frame" aria-hidden="true"></div>
				{/if}

				{#if result}
					{#key result}
						<div class="result {result.kind}" class:calm role="status" aria-live="polite">
							{#if result.kind === 'in'}
								<span class="mark"><i class="fa-solid fa-check" aria-hidden="true"></i></span>
								<strong>{result.name}</strong>
								<span>Checked in</span>
							{:else if result.kind === 'again'}
								<strong>{result.name}</strong>
								<span>Already checked in</span>
							{:else if result.kind === 'outside'}
								<strong>{result.name}</strong>
								<span>Not part of this session</span>
								<div class="choices">
									<button type="button" class="p-btn primary" title="Check them in to this session anyway" on:click={() => result?.id && letIn(result.id)}>Let them join</button>
									<button type="button" class="p-btn" title="Do not check them in" on:click={() => (result = null)}>Skip</button>
								</div>
							{:else}
								<strong>Not a MAIA check-in code</strong>
								<span>Ask them to open the code on their Account page</span>
							{/if}
						</div>
					{/key}
				{/if}
			</div>

			<div class="side">
				<label class="p-field">
					<span>Check in by name</span>
					<input class="p-input" type="search" bind:value={search} autocomplete="off" />
				</label>
				{#if matches.length}
					<ul class="p-card p-list">
						{#each matches as person (person.value)}
							<li class="p-row">
								<span>{person.label} <span class="p-small p-muted">{person.detail}{belongs.has(person.value) ? '' : ', not in this session'}</span></span>
								{#if present.has(person.value)}
									<span class="p-small p-ok">Checked in</span>
								{:else}
									<button type="button" class="p-btn small" title="Check {person.label} in" on:click={() => letIn(person.value)}>Check in</button>
								{/if}
							</li>
						{/each}
					</ul>
				{/if}

				<h3>{here} of {expected.length} checked in</h3>
				<ul class="people">
					{#each expected as person (person.id)}
						<li class:done={present.has(person.id)}>
							<i class="fa-solid {present.has(person.id) ? 'fa-circle-check' : 'fa-circle'}" aria-hidden="true"></i>
							<span>{person.name}</span>
							{#if !present.has(person.id)}
								<button type="button" class="p-link p-small" title="Check {person.name} in by hand" on:click={() => letIn(person.id)}>Check in</button>
							{/if}
						</li>
					{/each}
					{#each guests as person (person.id)}
						<li class="done">
							<i class="fa-solid fa-circle-check" aria-hidden="true"></i>
							<span>{person.name}</span><span class="p-small p-muted">joined</span>
						</li>
					{/each}
				</ul>
			</div>
		</div>
	</div>
</div>

<style>
	.sheet { position: fixed; inset: 0; z-index: 90; display: grid; place-items: center; padding: 16px; background: rgba(10, 8, 16, 0.5); }
	.scanner { width: min(920px, 100%); max-height: calc(100dvh - 32px); display: flex; flex-direction: column; gap: 14px; padding: 18px; border-radius: var(--p-radius); background: var(--maia-card); border: 1px solid var(--maia-border); overflow: auto; }
	header { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
	h2 { margin: 0; font-size: 1.1rem; }
	h3 { margin: 6px 0 0; font-size: 0.9rem; font-weight: 600; }
	.body { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); gap: 16px; }
	.camera { position: relative; aspect-ratio: 1; border-radius: var(--p-radius); overflow: hidden; background: #0c0b10; }
	video { width: 100%; height: 100%; object-fit: cover; display: block; }
	video.hidden { display: none; }
	.placeholder { position: absolute; inset: 0; display: grid; place-items: center; padding: 24px; margin: 0; text-align: center; color: #c9c6d2; }
	.frame { position: absolute; inset: 18%; border: 2px solid rgba(255, 255, 255, 0.7); border-radius: var(--p-radius); pointer-events: none; }

	.result { position: absolute; inset: 0; z-index: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; padding: 20px; text-align: center; color: #fff; animation: fade 160ms ease-out; }
	.result strong { font-size: 1.35rem; font-weight: 600; }
	.result.in { background: #1f7a4d; }
	.result.again { background: rgba(20, 18, 28, 0.78); }
	.result.outside { background: rgba(20, 18, 28, 0.86); }
	.result.unknown { background: rgba(20, 18, 28, 0.72); }
	.mark { display: grid; place-items: center; width: 64px; height: 64px; border-radius: 50%; background: #fff; color: #1f7a4d; font-size: 1.8rem; margin-bottom: 6px; animation: pop 320ms cubic-bezier(0.2, 0.9, 0.3, 1.3); }
	.result.calm, .result.calm .mark { animation: none; }
	.choices { display: flex; gap: 8px; margin-top: 8px; }
	@keyframes fade { from { opacity: 0; } }
	@keyframes pop { from { transform: scale(0.4); opacity: 0; } }

	.side { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
	.people { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; overflow: auto; max-height: 320px; }
	.people li { display: flex; align-items: center; gap: 8px; padding: 4px 2px; font-size: 0.9rem; }
	.people li i { color: var(--maia-border); }
	.people li.done i { color: var(--p-ok); }
	.people li button { margin-left: auto; }
	@media (max-width: 720px) {
		.body { grid-template-columns: 1fr; }
		.veil { padding: 0; }
		.scanner { max-height: 100dvh; height: 100dvh; border-radius: 0; }
	}
</style>
