<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';

	type Choice = { value: string; label: string; text: string };
	/** What a new or edited item does in "Today". Each choice says what happens if nobody touches it. */
	let { name, value, choices }: { name: string; value: string; choices: Choice[] } = $props();
</script>

<fieldset>
	<legend class="text-sm font-semibold">{m.in_today()}</legend>
	<div class="mt-1 flex flex-col gap-2">
		{#each choices as choice (choice.value)}
			<label
				class="flex cursor-pointer items-start gap-3 rounded-2xl border border-line px-4 py-3 has-checked:border-accent has-checked:bg-soft"
			>
				<input
					class="mt-0.5 size-5 flex-none accent-accent"
					type="radio"
					{name}
					value={choice.value}
					checked={choice.value === value}
				/>
				<span>
					<span class="block font-semibold">{choice.label}</span>
					<span class="block text-sm text-muted">{choice.text}</span>
				</span>
			</label>
		{/each}
	</div>
</fieldset>
