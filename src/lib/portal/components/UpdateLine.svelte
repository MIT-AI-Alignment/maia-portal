<script lang="ts">
	// One update on a project (updates.ts): who wrote it, what it is about, its words and its heart. Whoever wrote it, the leads and exec
	// can change or delete it here.
	import Avatar from './Avatar.svelte';
	import Heart from './Heart.svelte';
	import Who from './Who.svelte';
	import { confirm } from '../confirm';
	import { shortDay } from '../format';
	import { keepDraft, keptDraft } from '../drafts';
	import { UPDATE_LENGTH, type Person, type Project, type ProjectUpdate } from '../model';
	import { areaOf } from '../projects';
	import { editUpdate, peopleById, removeUpdate } from '../store';
	import { editsUpdate, newsKey } from '../updates';

	export let project: Project;
	export let item: ProjectUpdate;
	export let person: Person;
	/** Among other projects' updates, under its day: with the project's name and no date. */
	export let named = false;

	// A change not saved yet is there again, with its box open (drafts.ts).
	const DRAFT = `update-edit:${project.id}:${item.id}`;
	let writing = keptDraft<string | null>(DRAFT, null, { was: item.text });
	$: keepDraft(DRAFT, writing !== null && writing !== item.text ? writing : null, { was: item.text });
	$: name = $peopleById.get(item.by)?.name ?? 'Someone';
	$: area = areaOf(project, item.part)?.name;
	$: edits = editsUpdate(project, person, item);
	function save() {
		if (writing === null) return;
		editUpdate(project.id, item.id, writing);
		writing = null;
	}
	async function remove() {
		if (await confirm({ title: 'Delete this update?', text: 'It leaves the portal and the project’s Google Doc, and its Slack message says it was deleted.', yes: 'Delete update', danger: true })) removeUpdate(project.id, item.id);
	}
</script>

<li>
	<Avatar peek small id={item.by} {name} />
	<div class="what">
		<div class="head">
			<Who id={item.by} />
			{#if named}<a class="where" href="/portal/projects/{project.id}/#updates" title="Open {project.name}"><i class={project.icon} aria-hidden="true"></i>{project.name}</a>{/if}
			{#if area}<span class="p-tag">{area}</span>{/if}
			{#if !named}<span class="p-small p-muted">{shortDay(item.at)}</span>{/if}
		</div>
		{#if writing !== null}
			<form on:submit|preventDefault={save}>
				<textarea class="p-input" aria-label="The update" bind:value={writing} maxlength={UPDATE_LENGTH} rows="3"></textarea>
				<div class="acts"><button type="button" class="p-btn small" title="Keep it as it was" on:click={() => (writing = null)}>Cancel</button><button type="submit" class="p-btn small primary" title="Save it here, on Slack and in the Google Doc" disabled={!writing.trim() || writing.trim() === item.text}>Save</button></div>
			</form>
		{:else}
			<p>{item.text}</p>
			<div class="acts"><Heart on={newsKey(project, item)} />{#if edits}<button type="button" class="p-link p-small" title="Change this update" on:click={() => (writing = item.text)}>Edit</button><button type="button" class="p-link p-small" title="Delete this update" on:click={remove}>Delete</button>{/if}</div>
		{/if}
	</div>
</li>

<style>
	li { display: flex; align-items: center; gap: 12px; padding: 14px 16px; }
	li + :global(li) { border-top: 1px solid var(--maia-border); }
	.what { flex: 1; min-width: 0; }
	.head { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; min-height: 24px; }
	.where { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: var(--maia-muted); }
	.where i { font-size: 11px; color: var(--maia-accent); }
	.where:hover { color: var(--maia-ink); }
	p { margin: 4px 0 0; max-width: 72ch; white-space: pre-line; overflow-wrap: anywhere; font-size: 15px; line-height: 1.5; }
	.acts { display: flex; align-items: center; gap: 14px; margin-top: 8px; }
	form { margin-top: 8px; }
	form .acts { justify-content: flex-end; gap: 8px; }
</style>
