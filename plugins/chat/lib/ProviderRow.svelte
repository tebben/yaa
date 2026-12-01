<script lang="ts">
import Bot from "@lucide/svelte/icons/bot";
import LoaderCircle from "@lucide/svelte/icons/loader-circle";
import LogIn from "@lucide/svelte/icons/log-in";
import type { PluginProvider } from "@yaa/contracts/plugin-manifest";
import type { ProviderStatus } from "@yaa/contracts/providers";
import { Icon } from "@yaa/ui";

// One agent row of the new-chat picker: its official icon (or spinner while
// starting), name, account/state subtitle and mono version or sign-in cue.
let {
	provider,
	status,
	checking,
	starting,
	selected,
	dim,
	disabled,
	onselect,
	onactivate,
}: {
	provider: PluginProvider;
	status: ProviderStatus | undefined;
	checking: boolean;
	starting: boolean;
	selected: boolean;
	dim: boolean;
	disabled: boolean;
	onselect: () => void;
	onactivate: () => void;
} = $props();

const ready = $derived(status?.state === "ready");
</script>

<button
	type="button"
	data-provider={provider.id}
	data-state={status?.state ?? "checking"}
	class={{ row: true, selected, unavailable: !ready && !starting, dim }}
	{disabled}
	onpointermove={onselect}
	onfocus={onselect}
	onclick={onactivate}
>
	<span class={{ icon: true, running: starting }}>
		{#if starting}
			<Icon icon={LoaderCircle} class="spin" />
		{:else}
			<Icon icon={provider.icon ?? Bot} />
		{/if}
	</span>
	<span class="text">
		<span class="name">{provider.title}</span>
		{#if starting}
			<span class="sub running" role="status">Starting…</span>
		{:else if status?.state === "ready" && status.account}
			<span class="sub">{status.account}</span>
		{:else if status?.state === "signed-out"}
			<span class="sub attention">Signed out</span>
		{:else if status?.state === "missing"}
			<span class="sub">{status.problem}</span>
		{:else if checking}
			<span class="sub">Checking…</span>
		{/if}
	</span>
	{#if status?.state === "ready"}
		<span class="detail">{status.version}</span>
	{:else if status?.state === "signed-out" && provider.login}
		<span class="signin"><Icon icon={LogIn} />Sign in</span>
	{:else if checking && !status}
		<span class="checking"><Icon icon={LoaderCircle} class="spin" /></span>
	{/if}
</button>

<style>
.row {
	display: flex;
	align-items: center;
	gap: var(--spacing-2_5);
	width: 100%;
	padding: var(--spacing-1_5) var(--spacing-2);
	border-radius: var(--radius-control);
	color: var(--color-text-soft);
	text-align: left;
	outline: none;
}

.row.selected {
	background: var(--color-selection);
	color: var(--color-text);
}

.row:focus-visible {
	outline: 1px solid var(--color-focus);
	outline-offset: -1px;
}

.row.dim {
	opacity: 0.5;
}

.icon {
	display: flex;
	flex: none;
	align-items: center;
	justify-content: center;
	width: var(--spacing-4);
	height: var(--spacing-4);
	color: var(--color-text-soft);
}

.row.selected .icon {
	color: var(--color-text);
}

.row.unavailable .icon {
	color: var(--color-text-muted);
}

.icon.running {
	color: var(--color-state-running);
}

.icon :global(svg),
.icon :global(span) {
	width: var(--spacing-4);
	height: var(--spacing-4);
}

.text {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-width: 0;
}

.name {
	overflow: hidden;
	color: var(--color-text);
	text-overflow: ellipsis;
	white-space: nowrap;
}

.row.unavailable .name {
	color: var(--color-text-soft);
}

.sub {
	color: var(--color-text-muted);
	font-size: var(--text-2xs);
}

.sub.running {
	color: var(--color-state-running);
}

.sub.attention {
	color: var(--color-state-attention);
}

.detail {
	flex: none;
	color: var(--color-text-muted);
	font-family: var(--font-mono);
	font-size: var(--text-3xs);
}

.signin {
	display: inline-flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-1);
	color: var(--color-accent);
	font-size: var(--text-3xs);
	font-weight: var(--font-weight-medium);
}

.signin :global(svg),
.checking :global(svg) {
	width: var(--spacing-3);
	height: var(--spacing-3);
}

.checking {
	display: flex;
	flex: none;
	color: var(--color-text-muted);
}

.row :global(.spin) {
	animation: spin 1s linear infinite;
}

@keyframes spin {
	to {
		transform: rotate(360deg);
	}
}

@media (prefers-reduced-motion: reduce) {
	.row :global(.spin) {
		animation: none;
	}
}
</style>
