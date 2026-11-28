<script lang="ts">
import { Button } from "@yaa/ui";
import { onMount } from "svelte";
import type { Providers } from "./providers.svelte.ts";

// Each provider with what stands between it and a chat: a start button, a
// sign-in button, or what is missing. An agent that cannot say whether it is
// signed in offers to sign in once it refused a chat.
let {
	providers,
	starting,
	refused,
	onstart,
	onsignin,
}: {
	providers: Providers;
	// The provider whose chat is starting.
	starting: string | undefined;
	// The provider whose last start failed.
	refused: string | undefined;
	onstart: (provider: string) => void;
	onsignin: (provider: string) => void;
} = $props();

onMount(() => providers.checkAll());
</script>

<ul>
	{#each providers.listed as provider (provider.id)}
		{@const status = providers.status(provider.id)}
		<li>
			<span class="provider">{provider.title}</span>
			{#if status?.state === "ready"}
				<span class="detail">
					{status.version}{status.account ? ` · ${status.account}` : ""}
				</span>
				<Button
					disabled={starting !== undefined}
					onclick={() => onstart(provider.id)}
				>
					Start {provider.title}
				</Button>
				{#if starting === provider.id}
					<span class="detail" role="status">Starting the agent…</span>
				{/if}
			{:else}
				{#if status?.state === "signed-out"}
					<span class="detail">Signed out.</span>
				{:else if status}
					<span class="detail">{status.problem}</span>
				{:else if providers.checking(provider.id)}
					<span class="detail">Checking…</span>
				{/if}
				<Button
					disabled={providers.checking(provider.id)}
					onclick={() => providers.check(provider.id)}
				>
					Check {provider.title} again
				</Button>
			{/if}
			{#if provider.login &&
				(status?.state === "signed-out" || refused === provider.id)}
				<Button onclick={() => onsignin(provider.id)}>
					Sign in to {provider.title}
				</Button>
			{/if}
		</li>
	{:else}
		<li class="detail">No agent provider is installed.</li>
	{/each}
</ul>

<style>
ul {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-4);
}

li {
	display: flex;
	flex-direction: column;
	align-items: flex-start;
	gap: var(--spacing-1);
}

.provider {
	color: var(--color-text);
}

.detail {
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}
</style>
