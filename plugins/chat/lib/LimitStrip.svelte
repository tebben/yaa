<script lang="ts">
import Hourglass from "@lucide/svelte/icons/hourglass";
import TriangleAlert from "@lucide/svelte/icons/triangle-alert";
import X from "@lucide/svelte/icons/x";
import { Icon, IconButton } from "@yaa/ui";
import type { LimitNotice } from "./limit-notice.ts";

// A subscription limit the chat is close to, above the prompt, joined to it
// as the queued messages are. A warning can be hidden; a limit reached
// cannot.
let {
	notice,
	onhide,
}: {
	notice: LimitNotice;
	onhide: () => void;
} = $props();
</script>

<div class={["limit", notice.level]} role="status">
	<Icon icon={notice.level === "reached" ? TriangleAlert : Hourglass} />
	<span class="text">{notice.text}</span>
	{#if notice.level === "warning"}
		<IconButton
			icon={X}
			label="Hide until the limit starts over"
			size="row"
			onclick={onhide}
		/>
	{/if}
</div>

<style>
.limit {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	min-height: var(--spacing-row);
	margin-inline: var(--spacing-3);
	padding: var(--spacing-0_5) var(--spacing-1) var(--spacing-0_5)
		var(--spacing-3);
	border: 1px solid
		color-mix(in srgb, var(--color-border-strong) 55%, var(--color-border));
	border-bottom: 0;
	border-radius: var(--radius-overlay) var(--radius-overlay) 0 0;
	background: var(--color-menu);
	font-size: var(--text-sm);
}

/* Under a queued message it continues that strip. */
:global(.queued) + .limit {
	border-radius: 0;
}

.limit :global(svg) {
	flex: none;
	width: var(--spacing-3);
	height: var(--spacing-3);
}

.warning > :global(svg) {
	color: var(--color-state-attention);
}

.reached > :global(svg) {
	color: var(--color-state-error);
}

.text {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	color: var(--color-text-soft);
	text-overflow: ellipsis;
	white-space: nowrap;
}
</style>
