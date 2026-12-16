<script lang="ts">
	// A form filled in inside the portal. Its questions are in lib/portal/portalForms.ts and its answers go to
	// Airtable (api/form). Files are sent one at a time after the answers, so a file that fails is tried again
	// without sending the rest twice.
	import { page } from '$app/stores';
	import { tick } from 'svelte';
	import Avatar from '$lib/portal/components/Avatar.svelte';
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	import Select from '$lib/portal/components/Select.svelte';
	import DateField from '$lib/portal/components/DateField.svelte';
	import { dayKey } from '$lib/portal/format';
	import { me, signOut } from '$lib/portal/store';
	import { asked, FILE_LIMIT, FILES_MOST, fileType, mayFill, money, PORTAL_FORMS, problems, type Answers, type PortalForm } from '$lib/portal/portalForms';

	type Attached = { key: number; name: string; size: number; blob: Blob; type: string; preview: string; sent: boolean; problem: string };

	const formOf = (name: string) => (Object.hasOwn(PORTAL_FORMS, name) ? PORTAL_FORMS[name] : null);
	$: id = $page.params.form ?? '';
	$: form = formOf(id);
	$: open = form && $me && mayFill(form, $me.role) ? form : null;

	const blank = (of: PortalForm | null): Answers => Object.fromEntries((of?.fields ?? []).map(field => [field.id, field.start ?? '']));
	let answers: Answers = blank(formOf($page.params.form ?? ''));
	let files: Attached[] = [];
	let wrong: Record<string, string> = {};
	let failed = '';
	let sending = false;
	let reading = 0;
	let dragging = false;
	// The row the answers went to, once they have: from then on only files are left to send.
	let record = '';
	let done = false;
	let node: HTMLFormElement;
	let count = 0;

	const today = dayKey(new Date());
	$: address = $me?.contactEmail || $me?.email || '';
	const size = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);
	const clear = (field: string) => { if (wrong[field]) { const { [field]: _, ...rest } = wrong; wrong = rest; } };

	/** A large photo made small enough to send; anything the browser cannot draw is left as it is. */
	async function shrink(file: File, type: string): Promise<{ blob: Blob; type: string; name: string }> {
		const same = { blob: file, type, name: file.name };
		if (!type.startsWith('image/') || type === 'image/gif' || file.size < 1.5 * 1024 * 1024) return same;
		try {
			const picture = await createImageBitmap(file);
			const scale = Math.min(1, 2400 / Math.max(picture.width, picture.height));
			const canvas = document.createElement('canvas');
			canvas.width = Math.round(picture.width * scale);
			canvas.height = Math.round(picture.height * scale);
			const draw = canvas.getContext('2d')!;
			draw.fillStyle = '#fff';
			draw.fillRect(0, 0, canvas.width, canvas.height);
			draw.drawImage(picture, 0, 0, canvas.width, canvas.height);
			const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.85));
			return blob && blob.size < file.size ? { blob, type: 'image/jpeg', name: file.name.replace(/\.[^.]+$/, '') + '.jpg' } : same;
		} catch {
			return same;
		}
	}
	async function add(list: FileList | null, field: string) {
		const refused: string[] = [];
		const room = FILES_MOST - files.length;
		const picked = [...(list ?? [])];
		if (picked.length > room) refused.push(`Up to ${FILES_MOST} files.`);
		reading += 1;
		for (const file of picked.slice(0, Math.max(0, room))) {
			const type = fileType(file.name, file.type);
			if (!type) { refused.push(`${file.name} is not a photo or PDF.`); continue; }
			const ready = await shrink(file, type);
			if (ready.blob.size > FILE_LIMIT) { refused.push(`${file.name} is over 4 MB.`); continue; }
			const drawn = ready.type.startsWith('image/') && ready.type !== 'image/heic' && ready.type !== 'image/heif';
			files = [...files, { key: (count += 1), name: ready.name, size: ready.blob.size, blob: ready.blob, type: ready.type, preview: drawn ? URL.createObjectURL(ready.blob) : '', sent: false, problem: '' }];
		}
		reading -= 1;
		clear(field);
		if (refused.length) wrong = { ...wrong, [field]: refused.join(' ') };
	}
	function remove(file: Attached) {
		if (file.preview) URL.revokeObjectURL(file.preview);
		files = files.filter(item => item.key !== file.key);
	}

	const said = async (response: Response) => ((await response.json().catch(() => null)) as { message?: string } | null)?.message;
	async function send() {
		if (!open || sending || reading) return;
		failed = '';
		const fileField = open.fields.find(field => field.type === 'files');
		if (!record) {
			wrong = problems(open, answers, today);
			if (fileField && !fileField.optional && !files.length) wrong = { ...wrong, [fileField.id]: 'Add a receipt' };
			if (Object.keys(wrong).length) {
				await tick();
				const first = node.querySelector<HTMLElement>('.bad');
				first?.scrollIntoView({ block: 'center', behavior: 'smooth' });
				first?.querySelector<HTMLElement>('input, textarea, button')?.focus({ preventScroll: true });
				return;
			}
		}
		sending = true;
		try {
			if (!record) {
				const response = await fetch(`/portal/api/form/${id}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(answers) });
				if (!response.ok) {
					failed = (await said(response)) ?? 'It could not be sent. Try again.';
					return;
				}
				record = ((await response.json()) as { record: string }).record;
			}
			for (const file of files.filter(item => !item.sent)) {
				const query = new URLSearchParams({ record, field: fileField!.id, name: file.name });
				const response = await fetch(`/portal/api/form/${id}/file?${query}`, { method: 'POST', headers: { 'content-type': file.type }, body: file.blob }).catch(() => null);
				file.sent = !!response?.ok;
				file.problem = file.sent ? '' : 'Not sent';
				files = files;
			}
			if (files.some(file => !file.sent)) failed = 'Your request is saved, but some files were not sent.';
			else {
				done = true;
				scrollTo({ top: 0 });
			}
		} catch {
			failed = 'It could not be sent. Check your connection and try again.';
		} finally {
			sending = false;
		}
	}
	function again() {
		files.forEach(file => file.preview && URL.revokeObjectURL(file.preview));
		files = [];
		answers = blank(form);
		record = '';
		wrong = {};
		failed = '';
		done = false;
	}
	$: total = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(money(answers.amount ?? '') ?? 0);
</script>

<svelte:head><title>{form?.title ?? 'Form'} | MAIA portal</title></svelte:head>

<div class="p-page narrow">
	<a class="p-back" href="/portal/account/?tab=links"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i>Forms</a>
	{#if !open}
		<div class="p-head"><h1>{form?.title ?? 'No such form'}</h1></div>
		<p class="p-muted">{form ? 'This form is for members.' : 'There is no form at this address.'}</p>
	{:else if done}
		<div class="p-head"><h1>Request sent</h1></div>
		<section class="p-card" aria-live="polite">
			<dl>
				<div><dt>Amount</dt><dd class="p-num">{total}</dd></div>
				<div><dt>Event</dt><dd>{answers.event}</dd></div>
				<div><dt>What you paid for</dt><dd>{answers.what}</dd></div>
				<div><dt>Receipts</dt><dd>{files.length}</dd></div>
				<div><dt>Payment</dt><dd>{answers.pay === 'PayPal' ? `PayPal, ${answers.paypal}` : `Bank transfer, set up by email to ${address}`}</dd></div>
			</dl>
		</section>
		<div class="after"><button type="button" class="p-btn" title="Start another request" on:click={again}>Send another</button></div>
	{:else}
		<div class="p-head"><h1>{open.title}<PageHelp /></h1></div>
		<form class="p-card" bind:this={node} on:submit|preventDefault={send} novalidate>
			<!-- Whose name and email go with the answers. -->
			<div class="account">
				<Avatar name={$me?.name ?? ''} />
				<span class="who"><strong>{$me?.name}</strong><span class="p-small p-muted p-cut">{address}</span></span>
				{#if !record}<button type="button" class="p-btn quiet small" title="Sign out and send this as someone else" disabled={sending} on:click={() => signOut($page.url.pathname)}>Switch account</button>{/if}
			</div>
			<fieldset disabled={sending || !!record}>
				{#each asked(open, answers) as field (field.id)}
					{@const error = wrong[field.id]}
					<div class="p-field" class:half={field.half} class:bad={error}>
						{#if field.type === 'pick' || field.type === 'date' || field.type === 'files' || field.type === 'switch'}
							<span id="label-{field.id}">{field.label}</span>
						{:else}
							<label class="p-label" for="field-{field.id}">{field.label}{#if field.optional}<span class="p-muted">(optional)</span>{/if}</label>
						{/if}

						{#if field.type === 'money'}
							<div class="money"><span aria-hidden="true">$</span><input id="field-{field.id}" class="p-input p-num" type="text" inputmode="decimal" autocomplete="off" aria-invalid={!!error} bind:value={answers[field.id]} on:input={() => clear(field.id)} /></div>
						{:else if field.type === 'date'}
							<DateField label={field.label} max={field.past ? today : ''} bind:value={answers[field.id]} on:change={() => clear(field.id)} />
						{:else if field.type === 'pick'}
							<Select label={field.label} searchable options={(field.options ?? []).map(value => ({ value, label: value }))} bind:value={answers[field.id]} on:change={() => clear(field.id)} />
						{:else if field.type === 'switch'}
							<div class="switch" role="radiogroup" aria-labelledby="label-{field.id}">
								{#each field.options ?? [] as option}
									<label class:on={answers[field.id] === option}><input type="radio" name={field.id} value={option} bind:group={answers[field.id]} />{option}</label>
								{/each}
							</div>
						{:else if field.type === 'text'}
							<textarea id="field-{field.id}" class="p-input" maxlength="4000" aria-invalid={!!error} bind:value={answers[field.id]} on:input={() => clear(field.id)}></textarea>
						{:else if field.type === 'email'}
							<input id="field-{field.id}" class="p-input" type="email" autocomplete="email" maxlength="300" aria-invalid={!!error} bind:value={answers[field.id]} on:input={() => clear(field.id)} />
						{:else if field.type === 'line'}
							<input id="field-{field.id}" class="p-input" type="text" maxlength="300" aria-invalid={!!error} bind:value={answers[field.id]} on:input={() => clear(field.id)} />
						{:else}
							{#if files.length}
								<ul class="files">
									{#each files as file (file.key)}
										<li>
											{#if file.preview}<img src={file.preview} alt="" />{:else}<span class="icon"><i class="fa-regular fa-file-lines" aria-hidden="true"></i></span>{/if}
											<span class="name p-cut">{file.name}</span>
											{#if file.problem}<span class="p-small p-bad">{file.problem}</span>{:else if file.sent}<i class="fa-solid fa-check p-ok" title="Sent" aria-label="Sent"></i>{:else}<span class="p-small p-muted p-num">{size(file.size)}</span>{/if}
											{#if !record}<button type="button" class="p-btn quiet small" title="Remove {file.name}" aria-label="Remove {file.name}" on:click={() => remove(file)}><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>{/if}
										</li>
									{/each}
								</ul>
							{/if}
							{#if files.length < FILES_MOST && !record}
								<!-- svelte-ignore a11y-no-noninteractive-element-interactions -->
								<label class="drop" class:dragging class:more={files.length} on:dragover|preventDefault={() => (dragging = true)} on:dragleave={() => (dragging = false)}
									on:drop|preventDefault={event => { dragging = false; add(event.dataTransfer?.files ?? null, field.id); }}>
									<input type="file" multiple accept="image/*,application/pdf" aria-labelledby="label-{field.id}" on:change={event => { const input = event.currentTarget; add(input.files, field.id).then(() => (input.value = '')); }} />
									<i class="fa-solid {reading ? 'fa-spinner fa-spin' : 'fa-paperclip'}" aria-hidden="true"></i>
									{files.length ? 'Add another' : 'Add photos or PDFs'}
								</label>
							{/if}
						{/if}
						{#if error}<p class="p-error" role="alert">{error}</p>{/if}
					</div>
				{/each}
			</fieldset>
			<footer>
				{#if failed}<p class="p-error" role="alert">{failed}</p>{/if}
				<button type="submit" class="p-btn primary" disabled={sending || !!reading}>{sending ? 'Sending…' : record ? 'Try the files again' : open.send}</button>
			</footer>
		</form>
	{/if}
</div>

<style>
	.account { display: flex; align-items: center; gap: 10px; padding: 14px 20px 0; }
	.account .p-btn { margin-right: -8px; }
	.who { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.35; }
	.who strong { font-weight: 600; }
	fieldset { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px 16px; margin: 0; padding: 20px; border: 0; min-width: 0; }
	.p-field { grid-column: 1 / -1; min-width: 0; }
	.p-field.half { grid-column: auto; }
	.p-field :global(.p-input:not(textarea)) { min-height: 40px; }
	.p-field :global(.p-select) { width: 100%; }
	/* The design panel's field colours are !important too. */
	.p-field.bad :global(.p-input), .p-field.bad .drop { border-color: var(--p-bad) !important; }
	.p-label .p-muted { font-weight: 400; margin-left: 0.4em; }
	.p-error { margin: 0; }
	.money { position: relative; }
	.money > span { position: absolute; left: 11px; top: 50%; transform: translateY(-50%); color: var(--maia-muted); }
	.money .p-input { padding-left: 25px; }

	.switch { display: grid; grid-template-columns: 1fr 1fr; border: 1px solid var(--maia-border); border-radius: 6px; overflow: hidden; background: var(--maia-canvas); }
	.switch label { position: relative; display: flex; align-items: center; justify-content: center; min-height: 38px; font-size: 14px; font-weight: 600; color: var(--maia-muted); cursor: pointer; transition: background-color 140ms ease, color 140ms ease; }
	.switch label + label { border-left: 1px solid var(--maia-border); }
	.switch label:hover { color: var(--maia-ink); }
	.switch label.on { background: var(--p-mark); color: var(--maia-ink); }
	.switch input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
	.switch label:focus-within { outline: 2px solid var(--maia-accent); outline-offset: -2px; }

	.files { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
	.files li { display: flex; align-items: center; gap: 10px; min-height: 48px; padding: 5px 6px; border: 1px solid var(--maia-border); border-radius: 6px; }
	.files :is(img, .icon) { flex: none; width: 36px; height: 36px; border-radius: 4px; object-fit: cover; }
	.icon { display: grid; place-items: center; background: var(--p-hover); color: var(--maia-muted); }
	.name { flex: 1; }
	.drop { position: relative; display: flex; align-items: center; justify-content: center; gap: 9px; min-height: 84px; border: 1px dashed color-mix(in srgb, var(--maia-muted) 60%, var(--maia-border)); border-radius: 6px; font-size: 14px; font-weight: 600; color: var(--maia-muted); cursor: pointer; transition: border-color 140ms ease, color 140ms ease, background-color 140ms ease; }
	.drop.more { min-height: 44px; }
	.drop:hover, .drop.dragging { border-color: var(--maia-accent); color: var(--maia-ink); background: var(--p-hover); }
	.drop:focus-within { outline: 2px solid var(--maia-accent); outline-offset: 2px; }
	.drop input { position: absolute; inset: 0; opacity: 0; cursor: pointer; font-size: 0; }

	footer { display: flex; align-items: center; justify-content: flex-end; gap: 14px; padding: 0 20px 20px; }
	footer .p-btn { height: 40px; padding: 0 18px; font-size: 14px; }

	dl { margin: 0; padding: 6px 20px; }
	dl div { display: grid; grid-template-columns: 140px minmax(0, 1fr); gap: 12px; padding: 9px 0; }
	dt { color: var(--maia-muted); }
	dd { margin: 0; overflow-wrap: anywhere; }
	.after { margin-top: 16px; }

	@media (max-width: 640px) {
		.account { padding: 12px 16px 0; }
		fieldset { padding: 16px; }
		footer { flex-direction: column; align-items: stretch; padding: 0 16px 16px; }
		footer .p-btn { height: 44px; }
		dl { padding: 6px 16px; }
		dl div { grid-template-columns: 112px minmax(0, 1fr); }
	}
</style>
