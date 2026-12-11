<script lang="ts">
import Bot from "@lucide/svelte/icons/bot";
import LoaderCircle from "@lucide/svelte/icons/loader-circle";
import LogIn from "@lucide/svelte/icons/log-in";
import type { PluginProvider } from "@yaa/contracts/plugin-manifest";
import type { ProviderStatus } from "@yaa/contracts/providers";
import { Icon } from "@yaa/ui";
import { rowNote } from "./agent-choice.ts";

// One agent row of the new-chat picker, always one line high: its official
// icon (or a spinner while starting), name, a note (account, Default,
// Signed out, Starting…), and the mono version or the sign-in cue. A check
// running keeps the row as it is.
let {
	provider,
	status,
	isDefault,
	starting,
	selected,
	dim,
	disabled,
	onselect,
	onactivate,
}: {
	provider: PluginProvider;
	status: ProviderStatus | undefined;
	isDefault: boolean;
	starting: boolean;
	selected: boolean;
	dim: boolean;
	disabled: boolean;
	onselect: () => void;
	onactivate: () => void;
} = $props();

const ready = $derived(status?.state === "ready");
const note = $derived(rowNote(status, { isDefault, starting }));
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
			<Icon icon={LoaderCircle} spin />
		{:else}
			<Icon icon={provider.icon ?? Bot} />
		{/if}
	</span>
	<span class="name">{provider.title}</span>
	<span
		class={{
			note: true,
			running: starting,
			attention: !starting && status?.state === "signed-out",
		}}
		role={starting ? "status" : undefined}
		>{note}</span
	>
	{#if status?.state === "signed-out" && provider.login && !starting}
		<span class="signin"><Icon icon={LogIn} />Sign in</span>
	{:else if status !== undefined && status.state !== "missing"}
		<span class="detail">{status.version}</span>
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
	white-space: nowrap;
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

.name {
	flex: none;
	max-width: 50%;
	overflow: hidden;
	color: var(--color-text);
	text-overflow: ellipsis;
}

.row.unavailable .name {
	color: var(--color-text-soft);
}

.note {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	color: var(--color-text-muted);
	font-size: var(--text-sm);
	text-overflow: ellipsis;
}

.note.running {
	color: var(--color-state-running);
}

.note.attention {
	color: var(--color-state-attention);
}

.detail {
	flex: none;
	color: var(--color-text-muted);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
}

.signin {
	display: inline-flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-1);
	color: var(--color-accent);
	font-size: var(--text-xs);
	font-weight: var(--font-weight-medium);
}

.signin :global(svg) {
	width: var(--spacing-3);
	height: var(--spacing-3);
}
</style>
