<script lang="ts">
	// A Slack channel by name. It is a link when the channel's id is known (Slack opens it
	// in the app or the browser); otherwise it is the name as plain text.
	import { slackUrl } from '../model';
	export let name: string;
	export let id: string | undefined = undefined;
</script>

{#if id}<a class="p-link" href={slackUrl(id)} target="_blank" rel="noopener" title="Open #{name} in Slack">#{name}</a>{:else}#{name}{/if}
