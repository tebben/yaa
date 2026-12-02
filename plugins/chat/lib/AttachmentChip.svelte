<script lang="ts">
import CircleDot from "@lucide/svelte/icons/circle-dot";
import File from "@lucide/svelte/icons/file";
import Image from "@lucide/svelte/icons/image";
import X from "@lucide/svelte/icons/x";
import { Icon } from "@yaa/ui";
import { attachmentLabel, type ChipAttachment } from "./attachment-label.ts";

// A file, image or issue a prompt carries.
let {
	attachment,
	onopen,
	onremove,
}: {
	attachment: ChipAttachment;
	onopen?: (() => void) | undefined;
	onremove?: () => void;
} = $props();

const { name, title } = $derived(attachmentLabel(attachment));
const icon = $derived(
	attachment.type === "file"
		? File
		: attachment.type === "issue"
			? CircleDot
			: Image,
);
</script>

<span class="chip" {title}>
	<Icon {icon} />
	{#if onopen}
		<button type="button" class="name" onclick={onopen}>{name}</button>
	{:else}
		<span class="name">{name}</span>
	{/if}
	{#if onremove}
		<button
			type="button"
			class="remove"
			aria-label={`Remove ${name}`}
			onclick={onremove}
		>
			<Icon icon={X} />
		</button>
	{/if}
</span>

<style>
.chip {
	display: inline-flex;
	align-items: center;
	gap: var(--spacing-1);
	min-width: 0;
	max-width: 100%;
	padding: var(--spacing-0_5) var(--spacing-1_5);
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-chip);
	font-family: var(--font-mono);
	font-size: var(--text-3xs);
}

.chip :global(svg) {
	flex: none;
	width: var(--spacing-3);
	height: var(--spacing-3);
}

.name {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

button {
	display: flex;
	outline-color: var(--color-focus);
}

button.name {
	display: block;
}

button.name:hover {
	text-decoration: underline;
}

.remove {
	color: var(--color-text-muted);
}

.remove:hover {
	color: var(--color-text);
}
</style>
