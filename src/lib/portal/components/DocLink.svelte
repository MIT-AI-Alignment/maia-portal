<script lang="ts">
	// The link to one of a project's Google Docs: Briefs and Updates (`facts.doc`), which Atlas copies them into, or its Planning Doc
	// (`facts.plan`). Only organizers and exec are sent either address (view.ts).
	export let href: string;
	export let name: string;
	export let label = 'Google Doc';
</script>

<a class="p-small" {href} target="_blank" rel="noopener noreferrer" title="Open {label === 'Google Doc' ? 'the Briefs and Updates doc' : label} of {name}"><i class="fa-regular fa-file-lines" aria-hidden="true"></i>{label}</a>

<style>
	a { display: inline-flex; align-items: center; gap: 6px; color: var(--maia-muted); white-space: nowrap; transition: color 140ms ease; }
	a:hover { color: var(--maia-accent); }
	i { font-size: 13px; }
</style>
