<script lang="ts">
	export let name: string;
	export let small = false;
	$: initials = name.split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase();
</script>

<span class="p-avatar" class:small aria-hidden="true">{initials}</span>
