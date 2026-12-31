<script lang="ts">
	import { enhance } from '$app/forms';
	import cat from '#lib/assets/favicon.svg';
	import Credentials from '#lib/components/Credentials.svelte';
	import FormMessage from '#lib/components/FormMessage.svelte';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();
</script>

<svelte:head><title>{m.sign_in()} · {m.app_name()}</title></svelte:head>

<div class="mx-auto max-w-sm pt-8">
	<img src={cat} alt="" class="size-20" />
	<h1 class="title mt-6">{m.sign_in()}</h1>

	<form method="POST" class="mt-6 flex flex-col gap-4" {@attach enhance()}>
		<Credentials />
		<FormMessage message={form?.message} />
		<button class="button">{m.sign_in()}</button>
	</form>
</div>
