<script lang="ts">
	// A person's role. Pass `standing` to show where they stand: purple for someone active,
	// grey and named for someone inactive or an alum, with what that means on hover.
	// Without it the role keeps its own colour.
	import { ROLES, standingNote, type Role, type Standing } from '../model';
	export let role: Role;
	export let standing: Standing | undefined = undefined;
	$: label = standing === 'alum' ? 'Alum' : standing === 'inactive' ? `Inactive ${ROLES[role].label.toLowerCase()}` : ROLES[role].label;
</script>

<span class="p-tag {role}" class:live={standing === 'active'} class:past={standing === 'inactive' || standing === 'alum'} title={standing ? standingNote(role, standing) || undefined : undefined}>{label}</span>
