<script lang="ts">
import { type LucideIcon, X } from "@lucide/svelte";
import { IconButton, Modal } from "@yaa/ui";
import type { Snippet } from "svelte";

// A dialog of the Knowledge section: its icon and title, then its fields,
// then a note and its buttons. Ctrl Enter presses the main one,
// `onsubmit`.
let {
	icon: Icon,
	title,
	description,
	onclose,
	onsubmit,
	children,
	note,
	actions,
}: {
	icon: LucideIcon;
	title: string;
	description?: string | undefined;
	onclose: () => void;
	onsubmit: () => void;
	children: Snippet;
	note?: Snippet;
	actions: Snippet;
} = $props();
</script>

<Modal
	label={title}
	size="medium"
	{onclose}
	onkeydown={(event) => {
		if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
			event.preventDefault();
			onsubmit();
		}
	}}
>
	<header>
		<span class="icon"><Icon size={16} /></span>
		<div class="text">
			<h2>{title}</h2>
			{#if description !== undefined}
				<p>{description}</p>
			{/if}
		</div>
		<IconButton icon={X} label="Close" onclick={onclose} />
	</header>
	<div class="body">
		{@render children()}
	</div>
	<footer>
		<div class="note">
			{#if note}
				{@render note()}
			{/if}
		</div>
		{@render actions()}
	</footer>
</Modal>

<style>
header {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-3);
	padding: var(--spacing-3) var(--spacing-3) var(--spacing-3) var(--spacing-4);
	border-bottom: 1px solid var(--color-border);
}
.icon {
	display: flex;
	flex: none;
	padding: var(--spacing-1_5);
	border-radius: var(--radius-control);
	background: var(--color-accent-soft);
	color: var(--color-accent);
}
.text {
	flex: 1;
	min-width: 0;
}
h2 {
	margin: 0;
	font-size: var(--text-base);
	font-weight: var(--font-weight-semibold);
	line-height: var(--leading-base);
}
p {
	margin: var(--spacing-1) 0 0;
	color: var(--color-text-soft);
	font-size: var(--text-sm);
}
.body {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: var(--spacing-3);
	min-height: 0;
	padding: var(--spacing-4);
	overflow: hidden auto;
}
footer {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-2);
	padding: var(--spacing-3) var(--spacing-4);
	border-top: 1px solid var(--color-border);
	background: var(--color-menu);
}
.note {
	flex: 1;
	min-width: 0;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
</style>
