<script lang="ts">
	// A form filled in inside the portal. Its questions are in lib/portal/portalForms.ts and its answers go to
	// Airtable (api/form). Files are sent one at a time after the answers, so a file that fails is tried again
	// without sending the rest twice.
	import { page } from '$app/stores';
	import { tick } from 'svelte';
	import { slide } from 'svelte/transition';
	import Avatar from '$lib/portal/components/Avatar.svelte';
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	import Select from '$lib/portal/components/Select.svelte';
	import DateField from '$lib/portal/components/DateField.svelte';
	import { keepDraft, keptDraft } from '$lib/portal/drafts';
	import { dayKey } from '$lib/portal/format';
	import { OPENS_SOON, formClosed } from '$lib/portal/opening';
	import { db, me } from '$lib/portal/store';
	import { asked, FILE_LIMIT, FILES_MOST, fileType, MISSING, mayFill, money, needed, helpable, PORTAL_FORMS, problems, SUPPORT_TOPICS, ticked, withProjects, type Answers, type FormField, type PortalForm } from '$lib/portal/portalForms';

	type Attached = { key: number; name: string; size: number; blob: Blob; type: string; preview: string; sent: boolean; problem: string };

	const formOf = (name: string) => (Object.hasOwn(PORTAL_FORMS, name) ? PORTAL_FORMS[name] : null);
	$: id = $page.params.form ?? '';
	$: form = formOf(id);
	$: closed = formClosed($me, id);
	$: open = form && !closed && mayFill(form, $me?.role) ? withProjects(form, $db.projects) : null;
	$: guest = !$me;

	const blank = (of: PortalForm | null): Answers => Object.fromEntries((of?.fields ?? []).map(field => [field.id, field.start ?? '']));
	let answers: Answers = blank(formOf($page.params.form ?? ''));
	// The sign-in page and the email saying an address has no account link here with that address after the #.
	const typed = new URLSearchParams($page.url.hash.slice(1)).get('email');
	if (typed && 'email' in answers) answers.email = typed;
	if (typed && 'loginEmail' in answers) answers.loginEmail = typed;
	// A project's page links here with that project chosen.
	const chosen = helpable($db.projects).find(project => project.id === $page.url.searchParams.get('project'));
	if (chosen && 'projects' in answers) answers.projects = chosen.name;
	// A link to Portal support can come with its topic picked.
	const topic = $page.url.searchParams.get('topic') ?? '';
	if ('request' in answers && SUPPORT_TOPICS.includes(topic)) answers.request = topic;
	// Answers not sent yet are there again (drafts.ts), under anything the address asks for. Files and what is ticked to agree are not kept.
	const DRAFT = `form:${$page.params.form ?? ''}`;
	const asGiven = JSON.stringify(answers);
	{
		const blanks = blank(formOf($page.params.form ?? ''));
		const left = keptDraft<Answers>(DRAFT, {});
		for (const field of Object.keys(answers)) if (field in left && answers[field] === blanks[field]) answers[field] = left[field];
	}
	const kept = (all: Answers) => Object.fromEntries(Object.entries(all).filter(([field]) => form?.fields.find(one => one.id === field)?.type !== 'agree'));
	$: if (form && DRAFT === `form:${id}`) keepDraft(DRAFT, record || JSON.stringify(answers) === asGiven ? null : kept(answers), { tab: !!form.unsigned });
	// Hidden from people; see api/form.
	let site = '';
	let files: Attached[] = [];
	let wrong: Record<string, string> = {};
	let failed = '';
	let sending = false;
	let reading = 0;
	let dragging = false;
	// The row the answers went to, once they have: from then on only files are left to send.
	let record = '';
	let done = false;
	// Where exec will talk with someone who offered to help.
	let reached: 'Slack' | 'Email' | undefined;
	// What to do next, when the portal has already started on it.
	let next = '';
	let node: HTMLFormElement;
	let count = 0;

	const today = dayKey(new Date());
	const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
	$: address = $me?.contactEmail || $me?.email || '';
	const size = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);
	/** Marked as left out, and no longer needed now that another question is answered. */
	const settled = (id: string) => { const field = open?.fields.find(one => one.id === id); return wrong[id] === MISSING && !!field && !needed(field, answers); };
	/** Takes away the errors an answer settles: its own, and that of a question it can stand in for. */
	const clear = (field: string) => { if (Object.keys(wrong).length) wrong = Object.fromEntries(Object.entries(wrong).filter(([id]) => id !== field && !settled(id))); };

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
		if (!open || open.draft || sending || reading) return;
		failed = '';
		const fileField = open.fields.find(field => field.type === 'files');
		if (!record) {
			wrong = problems(open, answers, today, guest);
			if (fileField && !fileField.optional && !files.length) wrong = { ...wrong, [fileField.id]: MISSING };
			if (Object.keys(wrong).length) {
				await tick();
				const first = node.querySelector<HTMLElement>('[data-missed]');
				first?.scrollIntoView({ block: 'center', behavior: 'smooth' });
				first?.querySelector<HTMLElement>('input, textarea, button')?.focus({ preventScroll: true });
				return;
			}
		}
		sending = true;
		try {
			if (!record) {
				const response = await fetch(`/portal/api/form/${id}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...answers, site }) });
				if (!response.ok) {
					failed = (await said(response)) ?? 'It could not be sent. Try again.';
					return;
				}
				const saved = (await response.json()) as { record: string; reached?: 'Slack' | 'Email'; next?: string };
				record = saved.record;
				reached = saved.reached;
				next = saved.next ?? '';
			}
			for (const file of files.filter(item => !item.sent)) {
				const query = new URLSearchParams({ record, field: fileField!.id, name: file.name });
				const response = await fetch(`/portal/api/form/${id}/file?${query}`, { method: 'POST', headers: { 'content-type': file.type }, body: file.blob }).catch(() => null);
				file.sent = !!response?.ok;
				file.problem = file.sent ? '' : 'Not sent';
				files = files;
			}
			if (files.some(file => !file.sent)) failed = 'Your answers are saved, but some files were not sent.';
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
		next = '';
		wrong = {};
		failed = '';
		done = false;
	}
	function toggle(field: string, options: string[], option: string) {
		const on = ticked(answers[field]);
		answers[field] = options.filter(item => (item === option ? !on.includes(item) : on.includes(item))).join('\n');
		clear(field);
	}
	const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
	const day = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
	/** An answer as the page after sending shows it; empty for one left out. */
	function shown(field: FormField): string {
		const answer = (answers[field.id] ?? '').trim();
		if (field.type === 'files') return files.length ? String(files.length) : '';
		if (!answer || field.type === 'agree') return '';
		if (field.type === 'money') return dollars.format(money(answer) ?? 0);
		if (field.type === 'date') return day.format(new Date(`${answer}T00:00:00Z`));
		if (field.type === 'checks') return ticked(answer).join(', ');
		return answer === 'Bank transfer' ? `Bank transfer, set up by email to ${address}` : named(answer);
	}
	/** "My name" reads as the name it stands for. */
	const named = (option: string) => (option === 'My name' ? $me?.name ?? option : option);
</script>

<svelte:head><title>{form?.title ?? 'Form'} | MAIA portal</title></svelte:head>

<div class="p-page narrow">
	<!-- A draft is opened from Applications, to see it as members will. -->
	{#if form?.draft}<a class="p-back" href="/portal/membership/?tab=check-in">Applications</a>
	{:else}<a class="p-back" href={guest ? '/portal/login/' : '/portal/account/?tab=forms'}>{guest ? 'Sign in' : 'Forms'}</a>{/if}
	{#if !open}
		<div class="p-head"><h1>{form?.title ?? 'No such form'}</h1></div>
		<p class="p-muted">{form && closed ? OPENS_SOON : form ? 'This form is for members.' : 'There is no form at this address.'}</p>
	{:else if done}
		<div class="p-head"><h1>{form?.sent}</h1></div>
		<section class="p-card" aria-live="polite">
			{#if reached}<p class="reached">{reached === 'Slack' ? 'You have a new Slack conversation with exec.' : `Exec will talk with you by email, at ${address}.`}</p>{/if}
			{#if next}<p class="reached">{next}</p>{/if}
			<dl>
				{#each asked(open, answers, guest).map(field => ({ field, text: shown(field) })).filter(row => row.text) as { field, text } (field.id)}
					<div><dt>{field.label}</dt><dd class:p-num={field.type === 'money'}>{text}</dd></div>
				{/each}
			</dl>
		</section>
		<div class="after"><button type="button" class="p-btn" title="Start another one" on:click={again}>Send another</button></div>
	{:else}
		<div class="p-head"><div><h1>{open.title}<PageHelp /></h1>{#if open.intro}<p>{open.intro}</p>{/if}</div></div>
		<form class="p-card" bind:this={node} on:submit|preventDefault={send} novalidate>
			<!-- Whose name and email go with the answers. A form that can be unsigned asks at the end instead. -->
			{#if $me && !open.unsigned}<div class="account">
				<Avatar name={$me?.name ?? ''} />
				<span class="who"><strong>{$me?.name}</strong><span class="p-small p-muted p-cut">{address}</span></span>
			</div>{/if}
			<fieldset disabled={sending || !!record}>
				{#each asked(open, answers, guest) as field (field.id)}
					{@const error = wrong[field.id]}
					{#if field.part}<h2>{field.part}</h2>{/if}
					<div class="p-field" transition:slide={{ duration: calm ? 0 : 180 }} class:half={field.half} class:short={field.type === 'date' || field.type === 'money'} data-must={needed(field, answers) ? '' : undefined} data-missed={error ? '' : undefined}>
						{#if field.type === 'agree'}
							<label class="box"><input class="p-check" type="checkbox" checked={answers[field.id] === 'yes'} on:change={event => { answers[field.id] = event.currentTarget.checked ? 'yes' : ''; clear(field.id); }} /><span>{field.label}</span></label>
						{:else if field.type === 'pick' || field.type === 'date' || field.type === 'files' || field.type === 'switch' || field.type === 'checks'}
							<span id="label-{field.id}">{field.label}{#if field.recommended}<span class="p-muted opt">(recommended)</span>{/if}</span>
						{:else}
							<label class="p-label" for="field-{field.id}">{field.label}</label>
						{/if}

						{#if field.type === 'money'}
							<div class="money"><span aria-hidden="true">$</span><input id="field-{field.id}" class="p-input p-num" type="text" inputmode="decimal" autocomplete="off" aria-invalid={!!error} bind:value={answers[field.id]} on:input={() => clear(field.id)} /></div>
						{:else if field.type === 'date'}
							<DateField label={field.label} max={field.past ? today : ''} min={field.from === 'today' ? today : field.from ? answers[field.from] || today : ''} bind:value={answers[field.id]} on:change={() => clear(field.id)} />
						{:else if field.type === 'pick'}
							<Select label={field.label} searchable={(field.options ?? []).length > 10} options={(field.options ?? []).map(value => ({ value, label: value }))} bind:value={answers[field.id]} on:change={() => clear(field.id)} />
						{:else if field.type === 'switch'}
							<div class="p-seg" role="radiogroup" aria-labelledby="label-{field.id}">
								{#each field.options ?? [] as option}
									<label class:on={answers[field.id] === option}><input type="radio" name={field.id} value={option} bind:group={answers[field.id]} on:change={() => clear(field.id)} />{named(option)}</label>
								{/each}
							</div>
						{:else if field.projects}
							<Select label={field.label} multiple searchable={(field.options ?? []).length > 10} options={(field.options ?? []).map(value => ({ value, label: value }))} value={ticked(answers[field.id])}
								on:change={event => { answers[field.id] = [event.detail].flat().join('\n'); clear(field.id); }} />
						{:else if field.type === 'checks'}
							<div class="checks" role="group" aria-labelledby="label-{field.id}">
								{#each field.options ?? [] as option}
									<label class="box"><input class="p-check" type="checkbox" checked={ticked(answers[field.id]).includes(option)} on:change={() => toggle(field.id, field.options ?? [], option)} />{option}</label>
								{/each}
							</div>
						{:else if field.type === 'text'}
							<textarea id="field-{field.id}" class="p-input" maxlength="4000" aria-invalid={!!error} bind:value={answers[field.id]} on:input={() => clear(field.id)}></textarea>
						{:else if field.type === 'email'}
							<input id="field-{field.id}" class="p-input" type="email" autocomplete={field.guest || field.id === 'paypal' ? 'email' : 'off'} maxlength="300" aria-invalid={!!error} bind:value={answers[field.id]} on:input={() => clear(field.id)} />
						{:else if field.type === 'line' || field.type === 'link'}
							<input id="field-{field.id}" class="p-input" type="text" inputmode={field.type === 'link' ? 'url' : 'text'} autocomplete={field.guest ? 'name' : 'off'} maxlength="300" aria-invalid={!!error} bind:value={answers[field.id]} on:input={() => clear(field.id)} />
						{:else if field.type === 'files'}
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
									{files.length ? 'Add another' : field.id === 'screenshot' ? 'Add screenshots' : 'Add photos or PDFs'}
								</label>
							{/if}
						{/if}
						{#if error === MISSING}<p class="sr-only" role="alert">{field.label} is required</p>{:else if error}<p class="p-error" role="alert">{error}</p>{/if}
					</div>
				{/each}
			</fieldset>
			{#if guest}<div class="trap" aria-hidden="true"><input type="text" name="site" tabindex="-1" autocomplete="off" bind:value={site} /></div>{/if}
			<footer>
				{#if failed}<p class="p-error" role="alert">{failed}</p>{/if}
				<button type="submit" class="p-btn primary" disabled={sending || !!reading || open.draft} title={open.draft ? 'Not open to members yet' : undefined}>{sending ? 'Sending…' : record ? 'Try the files again' : open.send}</button>
			</footer>
		</form>
	{/if}
</div>

<style>
	.account { display: flex; align-items: center; gap: 10px; padding: 14px 20px 0; }
	.who { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.35; }
	.who strong { font-weight: 600; }
	fieldset { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px 16px; margin: 0; padding: 20px; border: 0; min-width: 0; }
	.p-field { grid-column: 1 / -1; min-width: 0; }
	.p-field.half { grid-column: auto; }
	.p-field :global(.p-input:not(textarea)) { min-height: 40px; }
	.p-field :global(.p-select) { width: 100%; }
	.p-field[data-missed] :global(:is(.p-input, .p-check)), .p-field[data-missed] .drop { border-color: var(--p-required) !important; }
	.p-error { margin: 0; }
	fieldset h2 { grid-column: 1 / -1; margin: 12px 0 -6px; font-size: 16px; }
	fieldset h2:first-child { margin-top: 0; }
	.p-field .opt { font-weight: 400; margin-left: 0.4em; }
	.checks { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 2px 16px; }
	.box { display: flex; align-items: center; gap: 10px; padding: 7px 0; font-size: 14px; font-weight: 400; line-height: 20px; cursor: pointer; }
	.trap { position: absolute; left: -9999px; }
	.money { position: relative; }
	.money > span { position: absolute; left: 11px; top: 50%; transform: translateY(-50%); color: var(--maia-muted); }
	.money .p-input { padding-left: 25px; }


	.files { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
	.files li { display: flex; align-items: center; gap: 10px; min-height: 48px; padding: 5px 6px; border: 1px solid var(--maia-border); border-radius: var(--p-radius); }
	.files :is(img, .icon) { flex: none; width: 36px; height: 36px; border-radius: 4px; object-fit: cover; }
	.icon { display: grid; place-items: center; background: var(--p-hover); color: var(--maia-muted); }
	.name { flex: 1; }
	.drop { position: relative; display: flex; align-items: center; justify-content: center; gap: 9px; min-height: 84px; border: 1px dashed color-mix(in srgb, var(--maia-muted) 60%, var(--maia-border)); border-radius: var(--p-radius); font-size: 14px; font-weight: 600; color: var(--maia-muted); cursor: pointer; transition: border-color 140ms ease, color 140ms ease, background-color 140ms ease; }
	.drop.more { min-height: 44px; }
	.drop:hover, .drop.dragging { border-color: var(--maia-accent); color: var(--maia-ink); background: var(--p-hover); }
	.drop:focus-within { outline: 2px solid var(--maia-accent); outline-offset: 2px; }
	.drop input { position: absolute; inset: 0; opacity: 0; cursor: pointer; font-size: 0; }

	footer { display: flex; align-items: center; justify-content: flex-end; gap: 14px; padding: 0 20px 20px; }
	footer .p-btn { height: 40px; padding: 0 18px; font-size: 14px; }

	dl { margin: 0; padding: 6px 20px; }
	dl div { display: grid; grid-template-columns: 140px minmax(0, 1fr); gap: 12px; padding: 9px 0; }
	dt { color: var(--maia-muted); }
	dd { margin: 0; overflow-wrap: anywhere; white-space: pre-line; }
	.reached { margin: 0; padding: 16px 20px 6px; }
	.after { margin-top: 16px; }

	@media (max-width: 640px) {
		.account { padding: 12px 16px 0; }
		fieldset { padding: 16px; }
		.p-field.half:not(.short) { grid-column: 1 / -1; }
		.p-field.short { justify-content: flex-end; }
		.checks { grid-template-columns: 1fr; }
		.box { padding: 10px 0; }
		footer { flex-direction: column; align-items: stretch; padding: 0 16px 16px; }
		footer .p-btn { height: 44px; }
		dl { padding: 6px 16px; }
		.reached { padding: 16px 16px 6px; }
		dl div { grid-template-columns: 112px minmax(0, 1fr); }
	}
</style>
