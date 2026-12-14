<script lang="ts">
import { Modal } from "@yaa/ui";
import type { Snippet } from "svelte";

// Reading mode: the document over the whole window, in a dialog; Escape or
// its button leaves it.
let {
	label,
	onclose,
	children,
}: { label: string; onclose: () => void; children: Snippet } = $props();
</script>

<Modal {label} size="full" {onclose}>{@render children()}</Modal>
