<script lang="ts">
import type { Snippet } from "svelte";
import type { ClassValue } from "svelte/elements";

// The settings page's column: centred and at most `settingsPage` wide, so on
// a wide window each control stays close to its label. The head, the scope
// strip, the rows and the keys share it, keeping one left edge.
let { class: extra, children }: { class?: ClassValue; children: Snippet } =
	$props();
</script>

<div class={["mx-auto w-full max-w-settings-page", extra]}>
	{@render children()}
</div>
