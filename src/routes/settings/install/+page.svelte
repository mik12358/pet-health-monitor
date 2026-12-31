<script lang="ts">
	import FormMessage from '#lib/components/FormMessage.svelte';
	import SettingsHeader from '#lib/components/SettingsHeader.svelte';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const phones = [
		{
			title: m.install_iphone,
			steps: [m.install_iphone_1, m.install_iphone_2, m.install_iphone_3, m.install_iphone_4]
		},
		{
			title: m.install_android,
			steps: [m.install_android_1, m.install_android_2, m.install_android_3]
		}
	];
</script>

<SettingsHeader title={m.install()} />

<div class="mt-4 flex max-w-4xl flex-col gap-6">
	<p class="max-w-xl">{m.install_text()}</p>
	{#if data.isLocalhost}<FormMessage message={m.install_localhost()} />{/if}
	<div>
		<!-- Caddy serves this file, not the app. -->
		<a class="button" href="/certificate.crt" rel="external">{m.install_certificate()}</a>
		<p class="mt-2 text-sm text-muted">{m.install_warning()}</p>
	</div>
	<div class="grid gap-6 lg:grid-cols-2">
		{#each phones as phone (phone.title)}
			<section>
				<h2 class="heading">{phone.title()}</h2>
				<ul class="mt-2 list-disc space-y-2 pl-5">
					{#each phone.steps as step (step)}<li>{step()}</li>{/each}
				</ul>
			</section>
		{/each}
	</div>
	<section>
		<h2 class="heading">{m.install_open()}</h2>
		<a class="font-semibold break-all text-accent underline" href={data.address} rel="external">
			{data.address}
		</a>
	</section>
</div>
