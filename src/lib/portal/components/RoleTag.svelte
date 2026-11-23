<script lang="ts">
	import { ROLES, type Role } from '../model';
	export let role: Role;
</script>

<span class="p-tag {role}">{ROLES[role].label}</span>
