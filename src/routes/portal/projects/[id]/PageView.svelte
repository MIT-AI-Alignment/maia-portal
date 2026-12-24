<script lang="ts">
	import { confirm } from '$lib/portal/confirm';
	import { answerHtml, fromHtml, richHtml } from '$lib/portal/rich';
	// One page of a project: notes, a table, a form, or a chart drawn from a table or form.
	// People on the project build and fill pages; leads decide who sees each page and can
	// delete it. A form can be answered by anyone who sees the page.
	import Select from '$lib/portal/components/Select.svelte';
	import BarChart from '$lib/portal/components/BarChart.svelte';
	import LineChart from '$lib/portal/components/LineChart.svelte';
	import {
		addColumn, addRow, peopleById, removeColumn, removePage, removeRow, setCell, submitForm, updateColumn, updatePage
	} from '$lib/portal/store';
	import { COLUMN_TYPES, MEASURES, type Cell, type ChartSpec, type Column, type ColumnType, type Project, type ProjectPage, type Row } from '$lib/portal/model';
	import { keepDraft, keptDraft } from '$lib/portal/drafts';
	import { chartPoints } from '$lib/portal/charts';
	import { shortDay } from '$lib/portal/format';

	export let project: Project;
	export let page: ProjectPage;
	/** On the project (or exec): may change what is on the page. */
	export let edit: boolean;
	/** Leads the project (or exec): may delete the page and choose who sees it. */
	export let lead: boolean;
	export let onRemoved: () => void;
	/** Shown inside another card (the project's Overview): no title bar and no card of its own. */
	export let bare = false;

	const TYPES = Object.entries(COLUMN_TYPES).map(([value, label]) => ({ value, label }));
	const AUDIENCE = [{ value: 'all', label: 'everyone who can see the project' }, { value: 'leads', label: 'leads and exec' }];
	$: name = (id?: string) => $peopleById.get(id ?? '')?.name ?? '';
	$: form = page.kind === 'form';
	$: thing = form ? 'question' : 'column';

	// Page name
	const retitle = (event: Event) => updatePage(project.id, page.id, { title: (event.currentTarget as HTMLInputElement).value });
	// Changing who can read the page takes effect for everyone at once, so it is confirmed first.
	let redo = 0;
	async function seenBy(to: unknown) {
		const leadsOnly = to === 'leads';
		if (leadsOnly === !!page.leadsOnly) return;
		const ok = await confirm(leadsOnly
			? { title: `Limit “${page.title}” to leads and exec?`, text: 'Contributors and everyone else who can see the project will no longer be able to open this page.', yes: 'Limit page', danger: true }
			: { title: `Show “${page.title}” to everyone who can see the project?`, text: 'Everyone who can see the project will be able to open this page and read what is on it.', yes: 'Show page' });
		if (ok) updatePage(project.id, page.id, { leadsOnly });
		else redo += 1;
	}
	async function remove() {
		if (!(await confirm({ title: `Delete “${page.title}”?`, text: 'The page and everything on it is removed for everyone on the project. This cannot be undone.', yes: 'Delete page', danger: true }))) return;
		removePage(project.id, page.id);
		onRemoved();
	}

	// Notes
	// A notes page reads like a document; Edit opens the text behind it. Bare, the card around it has the Edit button.
	export let writing = false;
	const DRAFT = `page:${project.id}:${page.id}`;
	let notes = '';
	let loaded = '';
	$: if (loaded !== page.id + (page.body ?? '')) {
		loaded = page.id + (page.body ?? '');
		notes = edit ? keptDraft(DRAFT, page.body ?? '', { was: page.body ?? '' }) : page.body ?? '';
		// Notes not saved yet are there again, open (drafts.ts).
		if (notes !== (page.body ?? '')) writing = true;
	}
	$: keepDraft(DRAFT, writing && notes !== (page.body ?? '') ? notes : null, { was: page.body ?? '' });
	function saveNotes() {
		updatePage(project.id, page.id, { body: notes });
		writing = false;
	}
	function cancelNotes() {
		notes = page.body ?? '';
		writing = false;
	}
	// Formatted text pasted from a document or a table keeps its links, lists and bold.
	function paste(event: ClipboardEvent) {
		const html = event.clipboardData?.getData('text/html');
		const text = html && fromHtml(html);
		if (!text) return;
		event.preventDefault();
		const box = event.currentTarget as HTMLTextAreaElement;
		box.setRangeText(text, box.selectionStart, box.selectionEnd, 'end');
		notes = box.value;
	}

	// Columns of a table, questions of a form
	let column = keptDraft(`column:${project.id}:${page.id}`, { name: '', type: 'text' as ColumnType, options: '', required: false });
	$: keepDraft(`column:${project.id}:${page.id}`, column.name || column.options ? column : null);
	let shaping = !!column.name;
	let problem = '';
	function newColumn() {
		problem = addColumn(project.id, page.id, { name: column.name, type: column.type, options: column.options.split(','), required: column.required }) ?? '';
		if (!problem) column = { name: '', type: 'text', options: '', required: false };
	}
	const pickType = (value: unknown) => (column.type = value as ColumnType);
	const rename = (item: Column, event: Event) => updateColumn(project.id, page.id, item.id, { name: (event.currentTarget as HTMLInputElement).value });
	const reoption = (item: Column, event: Event) => updateColumn(project.id, page.id, item.id, { options: (event.currentTarget as HTMLInputElement).value.split(',') });
	const require = (item: Column, event: Event) => updateColumn(project.id, page.id, item.id, { required: (event.currentTarget as HTMLInputElement).checked });
	const move = (item: Column, by: -1 | 1) => updateColumn(project.id, page.id, item.id, { move: by });

	// Cells
	function typed(item: Column, event: Event): Cell | null {
		const input = event.currentTarget as HTMLInputElement;
		if (item.type === 'check') return input.checked;
		if (item.type === 'number') return input.value === '' ? null : Number(input.value);
		return input.value;
	}
	const write = (rowId: string, item: Column, event: Event) => setCell(project.id, page.id, rowId, item.id, typed(item, event));
	const choose = (rowId: string, item: Column, value: unknown) => setCell(project.id, page.id, rowId, item.id, String(value));
	const show = (item: Column, value: Cell | undefined) =>
		value === undefined ? '' : item.type === 'check' ? (value ? 'Yes' : '') : item.type === 'date' ? shortDay(String(value)) : String(value);
	const inputType = (item: Column) => (item.type === 'number' ? 'number' : item.type === 'date' ? 'date' : 'text');

	// Looking at the rows: search, sort, totals. None of this changes what is stored.
	let query = '';
	let sort: { id: string; down: boolean } | null = null;
	const sortBy = (id: string) => (sort = sort?.id !== id ? { id, down: false } : sort.down ? null : { id, down: true });
	const order = (a: Cell | undefined, b: Cell | undefined) =>
		a === undefined ? (b === undefined ? 0 : 1) : b === undefined ? -1 : typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), undefined, { numeric: true });
	$: found = page.rows.filter(row => !query.trim() || [...Object.values(row.cells), name(row.by)].some(value => String(value).toLowerCase().includes(query.trim().toLowerCase())));
	$: rows = sort ? [...found].sort((a, b) => order(a.cells[sort!.id], b.cells[sort!.id]) * (sort!.down && a.cells[sort!.id] !== undefined && b.cells[sort!.id] !== undefined ? -1 : 1)) : found;
	const numbers = (list: Row[], id: string) => list.map(row => row.cells[id]).filter((value): value is number => typeof value === 'number');
	const sum = (values: number[]) => Math.round(values.reduce((a, b) => a + b, 0) * 100) / 100;
	$: totals = page.columns.some(item => item.type === 'number' || item.type === 'check') && rows.length > 1;
	function download() {
		const quote = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""')}"`;
		const lines = [
			[...page.columns.map(item => item.name), ...(form ? ['From', 'Date'] : [])],
			...rows.map(row => [...page.columns.map(item => row.cells[item.id] ?? ''), ...(form ? [name(row.by), row.at?.slice(0, 10) ?? ''] : [])])
		].map(line => line.map(quote).join(','));
		const link = document.createElement('a');
		link.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
		link.download = `${page.title}.csv`;
		link.click();
		URL.revokeObjectURL(link.href);
	}

	// Answering a form
	let answers = keptDraft<Record<string, Cell>>(`answers:${project.id}:${page.id}`, {});
	$: keepDraft(`answers:${project.id}:${page.id}`, Object.keys(answers).length ? answers : null);
	let sent = false;
	const answer = (item: Column, event: Event) => {
		const value = typed(item, event);
		if (value === null || value === '' || value === false) delete answers[item.id];
		else answers[item.id] = value;
		answers = answers;
	};
	const answerChoice = (item: Column, value: unknown) => (answers = { ...answers, [item.id]: String(value) });
	function send() {
		problem = submitForm(project.id, page.id, answers) ?? '';
		if (problem) return;
		answers = {};
		sent = true;
	}

	// Chart: which table or form it reads, what it groups by, what it measures.
	$: sources = project.pages.filter(item => item.kind === 'table' || item.kind === 'form');
	$: source = sources.find(item => item.id === page.chart?.sourceId);
	$: points = source && page.chart ? chartPoints(source, page.chart) : [];
	$: measurable = source?.columns.filter(item => item.type === 'number') ?? [];
	$: unit = !page.chart || page.chart.measure === 'count' ? (source?.kind === 'form' ? 'Answers' : 'Rows')
		: `${page.chart.measure === 'sum' ? 'Total' : 'Average'} ${source?.columns.find(item => item.id === page.chart?.valueOf)?.name ?? ''}`;
	function chart(change: Record<string, unknown>) {
		const patch = change as Partial<ChartSpec>;
		const from = sources.find(item => item.id === (patch.sourceId ?? page.chart?.sourceId)) ?? sources[0];
		if (!from?.columns.length) return;
		const changed = patch.sourceId && patch.sourceId !== page.chart?.sourceId;
		const next: ChartSpec = { sourceId: from.id, groupBy: from.columns[0].id, measure: 'count', kind: 'bar', ...(changed ? {} : page.chart), ...patch };
		if (next.measure !== 'count' && !from.columns.some(item => item.id === next.valueOf && item.type === 'number')) {
			next.valueOf = from.columns.find(item => item.type === 'number')?.id;
			if (!next.valueOf) next.measure = 'count';
		}
		updatePage(project.id, page.id, { chart: next });
	}
</script>

<div class="p-stack">
	{#if !bare}
	<div class="bar">
		{#if edit}
			<input class="title" value={page.title} maxlength="60" aria-label="Page name" on:change={retitle} />
		{:else}
			<h2 class="title">{page.title}</h2>
		{/if}
		{#if lead}
			<span class="p-muted">Visible to</span>
			{#key `${page.leadsOnly}${redo}`}<Select small value={page.leadsOnly ? 'leads' : 'all'} label="Who sees this page" options={AUDIENCE} on:change={event => seenBy(event.detail)} />{/key}
			<button title="Remove this page and everything on it. You are asked to confirm first." type="button" class="p-btn small quiet" on:click={remove}>Delete page</button>
		{:else}
			<span class="p-muted">Visible to {page.leadsOnly ? 'leads and exec' : 'everyone who can see the project'}</span>
		{/if}
	</div>

	{/if}

	{#if page.kind === 'notes'}
		<section class:p-card={!bare} class:bare>
			{#if writing}
				<div class="p-pad p-stack">
					<textarea class="p-input notes" bind:value={notes} aria-label={page.title} on:paste={paste}></textarea>
					<div class="end">
						<button title="Close and leave the page as it was" type="button" class="p-btn" on:click={cancelNotes}>Cancel</button>
						<button title="Save what you wrote" type="button" class="p-btn primary" disabled={notes === (page.body ?? '')} on:click={saveNotes}>Save</button>
					</div>
				</div>
			{:else}
				{#if edit && !bare}<header><span class="p-small p-muted">{page.body ? '' : 'Nothing written yet.'}</span><button title="Open the text of this page to write or paste into it" type="button" class="p-btn small" on:click={() => (writing = true)}>{page.body ? 'Edit' : 'Write something'}</button></header>{/if}
				{#if page.body}
					<div class="p-pad p-rich">{@html richHtml(page.body)}</div>
				{:else if bare ? !project.summary : !edit}
					<p class="p-empty">Nothing written yet.</p>
				{/if}
			{/if}
		</section>
	{/if}

	{#if page.kind === 'chart'}
		{#if edit}
			<section class="p-card">
				<header><h2>What to draw</h2></header>
				{#if sources.length}
					<div class="p-pad setup">
						<div class="p-field"><span>Rows from</span>
							<Select value={page.chart?.sourceId ?? ''} placeholder="Pick a table or form" label="Rows from" options={sources.map(item => ({ value: item.id, label: item.title }))} on:change={event => chart({ sourceId: String(event.detail) })} />
						</div>
						{#if source && page.chart}
							<div class="p-field"><span>One {page.chart.kind === 'line' ? 'point' : 'bar'} for each</span>
								<Select value={page.chart.groupBy} label="Group by" options={source.columns.map(item => ({ value: item.id, label: item.name }))} on:change={event => chart({ groupBy: String(event.detail) })} />
							</div>
							<div class="p-field"><span>Showing</span>
								<Select value={page.chart.measure} label="Measure" options={Object.entries(MEASURES).filter(([value]) => value === 'count' || measurable.length).map(([value, label]) => ({ value, label }))} on:change={event => chart({ measure: event.detail })} />
							</div>
							{#if page.chart.measure !== 'count'}
								<div class="p-field"><span>Number column</span>
									<Select value={page.chart.valueOf ?? ''} label="Number column" options={measurable.map(item => ({ value: item.id, label: item.name }))} on:change={event => chart({ valueOf: String(event.detail) })} />
								</div>
							{/if}
							<div class="p-field"><span>Drawn as</span>
								<Select value={page.chart.kind} label="Drawn as" options={[{ value: 'bar', label: 'Bars' }, { value: 'line', label: 'A line' }]} on:change={event => chart({ kind: event.detail })} />
							</div>
						{/if}
					</div>
					{#if source && page.chart && !measurable.length}<p class="p-pad p-small p-muted hint">Totals and averages need a number column in “{source.title}”.</p>{/if}
				{:else}
					<p class="p-empty">A chart counts the rows of a table or the answers to a form. Add one of those to this project first.</p>
				{/if}
			</section>
		{/if}
		{#if source && page.chart}
			<section class="p-card">
				<header><h2>{unit} by {source.columns.find(item => item.id === page.chart?.groupBy)?.name ?? ''}</h2><span class="p-small p-muted">From {source.title}, {source.rows.length} {source.rows.length === 1 ? 'row' : 'rows'}</span></header>
				{#if points.length}
					<div class="p-pad plot">
						{#if page.chart.kind === 'line' && points.length > 1}
							<LineChart labels={points.map(point => point.label)} series={[{ name: unit, values: points.map(point => point.value) }]} />
						{:else}
							<BarChart {points} />
						{/if}
					</div>
					<details class="values">
						<summary>Show the numbers</summary>
						<div class="p-table-wrap"><table class="p-table">
							<thead><tr><th>{source.columns.find(item => item.id === page.chart?.groupBy)?.name ?? ''}</th><th>{unit}</th></tr></thead>
							<tbody>{#each points as point (point.label)}<tr><td>{point.label}</td><td class="p-num">{point.value}</td></tr>{/each}</tbody>
						</table></div>
					</details>
				{:else}
					<p class="p-empty">Nothing to draw yet: “{source.title}” has no rows{page.chart.measure === 'count' ? '' : ' with a number in that column'}.</p>
				{/if}
			</section>
		{:else if !edit}
			<p class="p-card p-empty">This chart has not been set up yet.</p>
		{/if}
	{/if}

	{#if form}
		<div class:build={edit}>
			{#if edit}
				<section class="p-card">
					<header><h2>Questions</h2>
						<button title={page.open ? 'Stop taking answers to this form' : 'Let people answer this form again'} type="button" class="p-btn small" on:click={() => updatePage(project.id, page.id, { open: !page.open })}>{page.open ? 'Stop taking answers' : 'Take answers again'}</button>
					</header>
					<div class="p-pad p-stack">
						<label class="p-field"><span>Shown above the questions</span>
							<textarea class="p-input" rows="2" value={page.body ?? ''} on:change={event => updatePage(project.id, page.id, { body: event.currentTarget.value })}></textarea>
						</label>
						<ol class="shape">
							{#each page.columns as item, index (item.id)}
								<li>
									<span class="order">
										<button type="button" class="x" disabled={index === 0} aria-label="Move {item.name} up" title="Move up" on:click={() => move(item, -1)}><i class="fa-solid fa-chevron-up" aria-hidden="true"></i></button>
										<button type="button" class="x" disabled={index === page.columns.length - 1} aria-label="Move {item.name} down" title="Move down" on:click={() => move(item, 1)}><i class="fa-solid fa-chevron-down" aria-hidden="true"></i></button>
									</span>
									<div class="what">
										<input class="p-input" value={item.name} maxlength="60" on:change={event => rename(item, event)} aria-label="Question" />
										{#if item.type === 'choice'}<input class="p-input" value={(item.options ?? []).join(', ')} on:change={event => reoption(item, event)} aria-label="Options for {item.name}, separated by commas" />{/if}
										<span class="meta p-small p-muted">
											<span>{COLUMN_TYPES[item.type]}</span>
											<label class="tick"><input class="p-check" type="checkbox" checked={!!item.required} on:change={event => require(item, event)} /> Required</label>
										</span>
									</div>
									<button type="button" class="x" aria-label="Remove {item.name}" title="Remove question" on:click={() => removeColumn(project.id, page.id, item.id)}><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
								</li>
							{:else}
								<li class="p-muted none">No questions yet.</li>
							{/each}
						</ol>
						<form class="newcol" on:submit|preventDefault={newColumn}>
							<input class="p-input" bind:value={column.name} required maxlength="60" placeholder="New question" aria-label="New question" />
							<Select value={column.type} label="Kind of answer" options={TYPES} on:change={event => pickType(event.detail)} />
							{#if column.type === 'choice'}<input class="p-input wide" bind:value={column.options} required placeholder="Options, separated by commas" aria-label="Options" />{/if}
							<label class="tick p-small"><input class="p-check" type="checkbox" bind:checked={column.required} /> Required</label>
							<button title="Add a question to this form" type="submit" class="p-btn">Add question</button>
						</form>
						{#if problem && !sent}<p class="p-error" role="alert">{problem}</p>{/if}
					</div>
				</section>
			{/if}

			<section class="p-card answer">
				<header><h2>{edit ? 'What people see' : page.title}</h2><span class="p-small p-muted">{page.open ? 'Taking answers' : 'Closed'}</span></header>
				{#if sent}
					<div class="p-pad p-stack"><p class="intro">Sent. Thank you.</p><div><button title="Fill in the form again" type="button" class="p-btn small" on:click={() => (sent = false)}>Send another</button></div></div>
				{:else if !page.open}
					<p class="p-empty">This form is not taking answers.</p>
				{:else if !page.columns.length}
					<p class="p-empty">This form has no questions yet.</p>
				{:else}
					<form class="p-pad p-stack" on:submit|preventDefault={send}>
						{#if page.body}<p class="intro text">{page.body}</p>{/if}
						{#each page.columns as item (item.id)}
							{#if item.type === 'check'}
								<label class="tick"><input class="p-check" type="checkbox" checked={answers[item.id] === true} required={item.required} on:change={event => answer(item, event)} /> <span>{item.name}</span></label>
							{:else if item.type === 'choice'}
								<div class="p-field" data-must={!item.required ? undefined : answers[item.id] ? 'done' : 'empty'}><span>{item.name}</span>
									<Select value={String(answers[item.id] ?? '')} label={item.name} options={(item.options ?? []).map(option => ({ value: option, label: option }))} on:change={event => answerChoice(item, event.detail)} />
								</div>
							{:else}
								<label class="p-field"><span>{item.name}</span>
									{#if item.type === 'long'}
										<textarea class="p-input" rows="4" maxlength="10000" required={item.required} value={String(answers[item.id] ?? '')} on:input={event => answer(item, event)}></textarea>
									{:else}
										<input class="p-input" type={inputType(item)} required={item.required} value={answers[item.id] ?? ''} on:input={event => answer(item, event)} />
									{/if}
								</label>
							{/if}
						{/each}
						{#if problem && !edit}<p class="p-error" role="alert">{problem}</p>{/if}
						<div><button title="Send your answers" type="submit" class="p-btn primary">Send</button></div>
					</form>
				{/if}
			</section>
		</div>
	{/if}

	{#if page.kind === 'table' || (form && edit)}
		<section class="p-card">
			<header>
				<h2>{form ? 'Answers' : 'Rows'}</h2>
				<span class="acts">
					<span class="p-small p-muted p-num">{rows.length === page.rows.length ? `${page.rows.length} ${page.rows.length === 1 ? 'row' : 'rows'}` : `${rows.length} of ${page.rows.length}`}</span>
					{#if page.rows.length > 5}<input class="p-input find" type="search" bind:value={query} placeholder="Search" aria-label="Search the rows" />{/if}
					{#if page.rows.length}<button title="Download these rows as a spreadsheet file" type="button" class="p-btn small" on:click={download}>Download CSV</button>{/if}
					{#if edit && !form}<button title={shaping ? 'Close the column editor' : 'Add, rename, reorder or remove columns'} type="button" class="p-btn small" aria-pressed={shaping} on:click={() => (shaping = !shaping)}>{shaping ? 'Done with columns' : 'Edit columns'}</button>{/if}
				</span>
			</header>

			{#if shaping && edit && !form}
				<div class="p-pad p-stack cols">
					<ol class="shape">
						{#each page.columns as item, index (item.id)}
							<li>
								<span class="order">
									<button type="button" class="x" disabled={index === 0} aria-label="Move {item.name} left" title="Move left" on:click={() => move(item, -1)}><i class="fa-solid fa-chevron-up" aria-hidden="true"></i></button>
									<button type="button" class="x" disabled={index === page.columns.length - 1} aria-label="Move {item.name} right" title="Move right" on:click={() => move(item, 1)}><i class="fa-solid fa-chevron-down" aria-hidden="true"></i></button>
								</span>
								<div class="what">
									<input class="p-input" value={item.name} maxlength="60" on:change={event => rename(item, event)} aria-label="Column name" />
									{#if item.type === 'choice'}<input class="p-input" value={(item.options ?? []).join(', ')} on:change={event => reoption(item, event)} aria-label="Options for {item.name}, separated by commas" />{/if}
									<span class="meta p-small p-muted">{COLUMN_TYPES[item.type]}</span>
								</div>
								<button type="button" class="x" aria-label="Remove {item.name}" title="Remove column and what is in it" on:click={() => removeColumn(project.id, page.id, item.id)}><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
							</li>
						{/each}
					</ol>
					<form class="newcol" on:submit|preventDefault={newColumn}>
						<input class="p-input" bind:value={column.name} required maxlength="60" placeholder="New column" aria-label="New column" />
						<Select value={column.type} label="Kind of column" options={TYPES} on:change={event => pickType(event.detail)} />
						{#if column.type === 'choice'}<input class="p-input wide" bind:value={column.options} required placeholder="Options, separated by commas" aria-label="Options" />{/if}
						<button title="Add a column to this table" type="submit" class="p-btn">Add column</button>
					</form>
					{#if problem}<p class="p-error" role="alert">{problem}</p>{/if}
				</div>
			{/if}

			<div class="p-table-wrap">
				<table class="p-table text sheet">
					<thead>
						<tr>
							{#each page.columns as item (item.id)}
								<th class:n={item.type === 'number'} class:roomy={item.type === 'text' || item.type === 'long'} aria-sort={sort?.id === item.id ? (sort.down ? 'descending' : 'ascending') : 'none'}>
									<button type="button" class="sort" title="Sort by {item.name}" on:click={() => sortBy(item.id)}>
										{item.name}{#if sort?.id === item.id}<i class="fa-solid {sort.down ? 'fa-chevron-down' : 'fa-chevron-up'}" aria-hidden="true"></i>{/if}
									</button>
								</th>
							{/each}
							{#if form}<th>From</th>{/if}
							{#if edit}<th class="narrow"></th>{/if}
						</tr>
					</thead>
					<tbody>
						{#each rows as row (row.id)}
							<tr>
								{#each page.columns as item (item.id)}
									<td class:n={item.type === 'number'}>
										{#if edit && !form}
											{#if item.type === 'check'}
												<input class="p-check" type="checkbox" checked={row.cells[item.id] === true} on:change={event => write(row.id, item, event)} aria-label={item.name} />
											{:else if item.type === 'choice'}
												<Select small value={String(row.cells[item.id] ?? '')} placeholder="" label={item.name} options={(item.options ?? []).map(option => ({ value: option, label: option }))} on:change={event => choose(row.id, item, event.detail)} />
											{:else if item.type === 'long'}
												<textarea class="cell" rows="1" value={String(row.cells[item.id] ?? '')} on:change={event => write(row.id, item, event)} aria-label={item.name}></textarea>
											{:else}
												<input class="cell" type={inputType(item)} value={row.cells[item.id] ?? ''} on:change={event => write(row.id, item, event)} aria-label={item.name} />
											{/if}
										{:else if item.type === 'long'}<div class="long p-answer">{@html answerHtml(String(show(item, row.cells[item.id]) ?? ''))}</div>
										{:else}<span>{show(item, row.cells[item.id])}</span>{/if}
									</td>
								{/each}
								{#if form}<td class="p-small p-muted from">{name(row.by)}{row.at ? `, ${shortDay(row.at)}` : ''}</td>{/if}
								{#if edit}<td class="narrow"><button type="button" class="x" title="Remove row" aria-label="Remove row" on:click={() => removeRow(project.id, page.id, row.id)}><i class="fa-solid fa-xmark" aria-hidden="true"></i></button></td>{/if}
							</tr>
						{:else}
							<tr><td colspan={page.columns.length + 2} class="p-muted">{query ? 'Nothing matches.' : form ? 'No answers yet.' : 'No rows yet.'}</td></tr>
						{/each}
					</tbody>
					{#if totals}
						<tfoot>
							<tr>
								{#each page.columns as item (item.id)}
									<td class="p-small p-muted p-num" class:n={item.type === 'number'}>
										{#if item.type === 'number' && numbers(rows, item.id).length}Total {sum(numbers(rows, item.id))}{:else if item.type === 'check'}{rows.filter(row => row.cells[item.id] === true).length} of {rows.length}{/if}
									</td>
								{/each}
								{#if form}<td></td>{/if}
								{#if edit}<td></td>{/if}
							</tr>
						</tfoot>
					{/if}
				</table>
			</div>
			{#if edit && !form}
				<div class="p-pad tools"><button title="Add an empty row to fill in" type="button" class="p-btn" disabled={!page.columns.length} on:click={() => { query = ''; addRow(project.id, page.id); }}>Add row</button></div>
			{/if}
		</section>
	{/if}
</div>

<style>
	.bar { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
	.title { flex: 1; min-width: 180px; margin: 0; font-size: 18px; font-weight: 600; color: var(--maia-ink); background: transparent; border: 1px solid transparent; border-radius: var(--p-radius); padding: 4px 8px; margin-left: -9px; font-family: inherit; }
	input.title:hover { border-color: var(--maia-border); }
	input.title:focus { outline: none; border-color: var(--maia-accent); background: var(--maia-canvas); }
	.danger { background: var(--p-bad); border-color: var(--p-bad); color: #fff; }
	.notes { min-height: 280px; line-height: 1.6; }
	/* Inside the project's Overview: the card around it gives the padding. */
	.bare .p-pad { padding: 0; }
	.bare .p-empty { padding: 0; text-align: left; }
	.end { display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: 10px; }

	.done { background: var(--p-ok); border-color: var(--p-ok); opacity: 1; }
	.build { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); gap: 20px; align-items: start; }
	div:not(.build) > .answer { max-width: 640px; }
	.intro { margin: 0; }
	.tick { display: inline-flex; align-items: center; gap: 8px; cursor: pointer; }
	.acts { display: inline-flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
	.find { width: 160px; height: 30px; padding: 4px 10px; font-size: 14px; }
	.setup { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 14px; }
	.hint { padding-top: 0; margin: 0; }
	.plot { max-width: 720px; }
	.values summary { padding: 10px 16px; cursor: pointer; font-size: 14px; color: var(--maia-muted); }
	.values summary:hover { color: var(--maia-ink); }
	.values table { max-width: 420px; }
	.shape { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
	.shape li { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 10px; align-items: center; padding: 10px 0; }
	.shape li:first-child { border-top: 0; padding-top: 0; }
	.shape .none { display: block; }
	.order { display: flex; flex-direction: column; }
	.what { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
	.meta { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 16px; }
	.cols { max-width: 640px; }
	.newcol { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding-top: 12px; }
	.newcol .p-input { flex: 1 1 180px; min-width: 0; width: auto; }
	.newcol .wide { flex-basis: 100%; }
	.sheet th, .sheet td { min-width: 120px; overflow-wrap: anywhere; }
	.sheet td { padding: 4px 8px; vertical-align: middle; }
	.sheet :is(th, td).narrow { min-width: 0; width: 36px; text-align: right; }
	.sheet :is(th, td).n, .sheet td.n .cell { text-align: right; }
	.sheet tfoot td { border-top: 1px solid var(--maia-border); border-bottom: 0; padding: 8px 14px; }
	.sheet td > span { display: block; padding: 5px 6px; }
	.long { max-width: 420px; }
	.from { white-space: nowrap; }
	.sort { display: inline-flex; align-items: center; gap: 6px; font: inherit; font-weight: 600; color: inherit; padding: 0 6px; }
	.sort:hover { color: var(--maia-ink); }
	.sort i { font-size: 10px; color: var(--maia-accent); }
	.cell { width: 100%; min-width: 0; background: transparent; border: 1px solid transparent; border-radius: 4px; padding: 5px 6px; font: inherit; color: inherit; resize: none; }
	textarea.cell { display: block; field-sizing: content; min-height: 32px; max-height: 240px; }
	.sheet th.roomy { min-width: 200px; }
	.cell:hover { border-color: var(--maia-border); }
	.cell:focus { outline: none; border-color: var(--maia-accent); background: var(--maia-canvas); }
	.x { flex: none; width: 24px; height: 24px; border-radius: 4px; color: var(--maia-muted); font-size: 11px; }
	.x:hover:not(:disabled) { background: var(--p-hover); color: var(--maia-ink); }
	.x:disabled { opacity: 0.3; cursor: default; }
	@media (max-width: 900px) { .build { grid-template-columns: minmax(0, 1fr); } }
	@media (max-width: 600px) { .find { width: 100%; } }
</style>
