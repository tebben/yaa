<script lang="ts">
import RefreshCw from "@lucide/svelte/icons/refresh-cw";
import X from "@lucide/svelte/icons/x";
import { Button, IconButton } from "@yaa/ui";
import { onMount } from "svelte";
import ProviderRow from "./ProviderRow.svelte";
import type { ProviderPicker } from "./provider-picker.svelte.ts";
import type { Providers } from "./providers.svelte.ts";

// A menu-styled card of agent providers: arrow or J/K keys move through rows,
// Enter or click starts a ready agent, signs in a signed-out one, or re-checks
// a missing one.
let {
	providers,
	picker,
	starting,
	refused,
	failure,
	hasChats,
	onsignin,
	onback,
}: {
	providers: Providers;
	picker: ProviderPicker;
	starting: string | undefined;
	refused: string | undefined;
	failure: string | undefined;
	hasChats: boolean;
	onsignin: (provider: string) => void;
	onback: () => void;
} = $props();

const refusedProvider = $derived(
	refused === undefined
		? undefined
		: providers.listed.find(({ id }) => id === refused),
);

onMount(() => providers.checkAll());
</script>

<section class="card" aria-label="New chat">
	<header>
		<h2>New chat</h2>
		<div class="actions">
			<IconButton
				icon={RefreshCw}
				label="Check agents again"
				disabled={providers.anyChecking || starting !== undefined}
				onclick={() => providers.checkAll()}
			/>
			{#if hasChats}
				<IconButton
					icon={X}
					label="Back to chat"
					shortcut={["Esc"]}
					onclick={onback}
				/>
			{/if}
		</div>
	</header>
	<ul class="list" aria-label="Choose an agent" {@attach picker.attach}>
		{#each providers.listed as provider, index (provider.id)}
			{@const isStarting = starting === provider.id}
			<li>
				<ProviderRow
					{provider}
					status={providers.status(provider.id)}
					checking={providers.checking(provider.id)}
					starting={isStarting}
					selected={index === picker.selected}
					dim={starting !== undefined && !isStarting}
					disabled={starting !== undefined}
					onselect={() => picker.select(index)}
					onactivate={() => picker.activate(provider)}
				/>
			</li>
		{:else}
			<li class="empty">No agent provider is installed.</li>
		{/each}
	</ul>
	{#if failure}
		<footer class="failure">
			<p role="alert">{failure}</p>
			{#if refusedProvider?.login}
				<Button onclick={() => onsignin(refusedProvider.id)}>
					Sign in to {refusedProvider.title}
				</Button>
			{/if}
		</footer>
	{/if}
</section>

<style>
.card {
	width: 100%;
	max-width: var(--spacing-key-menu);
	margin: auto;
	overflow: hidden;
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-overlay);
	background: var(--color-overlay);
	box-shadow: var(--shadow-overlay);
}

header {
	display: flex;
	align-items: center;
	gap: var(--spacing-1);
	height: var(--spacing-panel-header);
	padding: 0 var(--spacing-1_5) 0 var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
}

h2 {
	flex: 1;
	min-width: 0;
	color: var(--color-text-soft);
	font-size: var(--text-sm);
	font-weight: var(--font-weight-medium);
}

.actions {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-0_5);
}

.list {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-0_5);
	padding: var(--spacing-1);
}

.empty {
	padding: var(--spacing-2);
	color: var(--color-text-muted);
}

.failure {
	display: flex;
	flex-direction: column;
	align-items: flex-start;
	gap: var(--spacing-2);
	padding: var(--spacing-2_5) var(--spacing-3);
	border-top: 1px solid var(--color-border);
	background: var(--color-menu);
}

.failure p {
	color: var(--color-state-error);
	font-size: var(--text-2xs);
	user-select: text;
}
</style>
