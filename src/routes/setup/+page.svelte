<script lang="ts">
	import { enhance } from '$app/forms';
	import cat from '#lib/assets/favicon.svg';
	import Credentials from '#lib/components/Credentials.svelte';
	import FormMessage from '#lib/components/FormMessage.svelte';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>{m.setup_title()} · {m.app_name()}</title></svelte:head>

<div class="mx-auto max-w-sm pt-8">
	<img src={cat} alt="" class="size-20" />
	<h1 class="title mt-6">{m.setup_title()}</h1>
	<p class="mt-2 text-lg text-muted">{m.setup_text()}</p>
	<form method="POST" class="mt-6 flex flex-col gap-4" {@attach enhance()}>
		<Credentials isNew minLength={data.minLength} />
		<FormMessage message={form?.message} />
		<button class="button">{m.create_user()}</button>
	</form>
</div>
