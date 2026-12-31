<script lang="ts">
	import { enhance } from '$app/forms';
	import FormMessage from '#lib/components/FormMessage.svelte';
	import SettingsHeader from '#lib/components/SettingsHeader.svelte';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const format = (at: Date) =>
		at.toLocaleString(getLocale(), {
			dateStyle: 'medium',
			timeStyle: 'short',
			timeZone: data.timeZone
		});
</script>

<SettingsHeader title={m.backup()} />

<div class="mt-4 flex max-w-xl flex-col gap-4">
	<p>{m.backup_text()}</p>
	{#if data.isOld}<FormMessage message={m.backup_old()} />{/if}
	<form method="POST" class="flex flex-col items-start gap-4" {@attach enhance()}>
		{#if form?.done}<FormMessage good message={m.backup_done()} />{/if}
		<button class="button">{m.backup_now()}</button>
	</form>
	<ul>
		{#each data.backups as backup (backup.date)}
			<li class="border-b border-line py-3">{format(backup.at)}</li>
		{:else}
			<li class="text-muted">{m.backup_none()}</li>
		{/each}
	</ul>
	<p class="text-muted">{m.backup_outside()}</p>
</div>
