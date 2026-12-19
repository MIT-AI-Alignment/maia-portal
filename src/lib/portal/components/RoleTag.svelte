<script lang="ts">
	// A person's role. Pass `standing` to show where they stand: purple for someone active,
	// grey and named for an affiliate or an alum, with what that means on hover.
	// Without it the role keeps its own colour.
	import { ROLES, roleLabel, standingNote, type Role, type Standing } from '../model';
	export let role: Role;
	export let standing: Standing | undefined = undefined;
	$: label = standing ? roleLabel(role, standing) : ROLES[role].label;
</script>

<span class="p-tag {role}" class:live={standing === 'active'} class:past={standing === 'inactive' || standing === 'alum'} title={standing ? standingNote(role, standing) || undefined : undefined}>{label}</span>
