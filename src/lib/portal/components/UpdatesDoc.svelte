<script lang="ts">
	// The link to the Google Doc a project's updates are discussed in (`facts.doc`). view.ts sends it to whoever gets the project's
	// Drive folder.
	export let href: string;
	export let name: string;
</script>

<a class="p-small" {href} target="_blank" rel="noopener noreferrer" title="Open the updates of {name} in Google Docs, where you can comment"><i class="fa-regular fa-file-lines" aria-hidden="true"></i>Google Doc</a>

<style>
	a { display: inline-flex; align-items: center; gap: 6px; color: var(--maia-muted); white-space: nowrap; transition: color 140ms ease; }
	a:hover { color: var(--maia-accent); }
	i { font-size: 13px; }
</style>
