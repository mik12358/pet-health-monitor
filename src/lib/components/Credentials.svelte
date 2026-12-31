<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';

	let { isNew = false, minLength }: { isNew?: boolean; minLength?: number } = $props();
</script>

<label class="label">
	{m.username()}
	<input
		class="field"
		name="username"
		required
		autocomplete={isNew ? 'off' : 'username'}
		autocapitalize="none"
		spellcheck="false"
	/>
</label>
<label class="label">
	{m.password()}
	<input
		class="field"
		name="password"
		type="password"
		required
		minlength={minLength}
		autocomplete={isNew ? 'new-password' : 'current-password'}
	/>
	{#if minLength}<span class="font-normal text-muted">
			{m.password_hint({ min: minLength })}
		</span>{/if}
</label>
