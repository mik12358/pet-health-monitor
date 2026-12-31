<script lang="ts">
	import { enhance } from '$app/forms';
	import Credentials from '#lib/components/Credentials.svelte';
	import FormMessage from '#lib/components/FormMessage.svelte';
	import SettingsHeader from '#lib/components/SettingsHeader.svelte';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const problem = $derived(form && 'message' in form ? form.message : undefined);
	const done = $derived(form && 'done' in form ? form.done : undefined);
	const aboutMe = $derived(form?.field === 'current' || form?.field === 'next');
</script>

<SettingsHeader title={m.account()} />

<div class="mt-6 grid max-w-4xl gap-10 lg:grid-cols-2">
	<section>
		<h2 class="heading">{m.people()}</h2>
		<ul class="mt-2">
			{#each data.people as person (person.id)}
				<li class="border-b border-line py-3">{person.name}</li>
			{/each}
		</ul>
		<form method="POST" action="?/add" class="mt-6 flex flex-col gap-4" {@attach enhance()}>
			<h3 class="font-bold">{m.person_add()}</h3>
			<Credentials isNew minLength={data.minLength} />
			{#if !aboutMe}<FormMessage message={problem ?? done} good={!problem} />{/if}
			<button class="button self-start">{m.create_user()}</button>
		</form>
	</section>
	<form
		method="POST"
		action="?/password"
		class="flex flex-col gap-4 self-start"
		{@attach enhance()}
	>
		<h2 class="heading">{m.password_change()}</h2>
		<input type="hidden" name="username" autocomplete="username" value={data.user?.name} />
		<label class="label">
			{m.password_current()}
			<input
				class="field"
				name="current"
				type="password"
				required
				autocomplete="current-password"
			/>
		</label>
		<label class="label">
			{m.password_new()}
			<input
				class="field"
				name="next"
				type="password"
				required
				minlength={data.minLength}
				autocomplete="new-password"
			/>
			<span class="font-normal text-muted">{m.password_hint({ min: data.minLength })}</span>
		</label>
		{#if aboutMe}<FormMessage message={problem ?? done} good={!problem} />{/if}
		<button class="button self-start">{m.password_change()}</button>
	</form>
</div>
