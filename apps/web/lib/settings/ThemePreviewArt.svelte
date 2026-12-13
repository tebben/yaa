<script lang="ts">
import type { ThemePreview } from "./theme-choices.ts";

// A theme drawn as a small window: the left menu, and two panels on the
// grid with a header strip and lines of text and code in its colours.
let { preview }: { preview: ThemePreview } = $props();
const code = $derived([
	{ colour: preview.accent, width: "w-1/3" },
	{ colour: preview.text, width: "w-2/3" },
	{ colour: preview.green, width: "w-1/2" },
	{ colour: preview.orange, width: "w-1/3" },
]);
const text = $derived([
	{ colour: preview.text, width: "w-3/4" },
	{ colour: preview.muted, width: "w-1/2" },
	{ colour: preview.accent, width: "w-1/3" },
	{ colour: preview.muted, width: "w-2/3" },
]);
</script>

<span
	class="flex aspect-video w-full overflow-hidden rounded-chip border border-border-strong"
	style:background-color={preview.chrome}
	aria-hidden="true"
>
	<span
		class="flex w-1/5 flex-col gap-1 px-1 py-1.5"
		style:background-color={preview.menu}
	>
		<span
			class="h-0.5 w-2/3 rounded-chip"
			style:background-color={preview.accent}
		></span>
		<span
			class="h-0.5 rounded-chip"
			style:background-color={preview.muted}
		></span>
		<span
			class="h-0.5 rounded-chip"
			style:background-color={preview.muted}
		></span>
	</span>
	<span class="flex flex-1 gap-0.5 p-0.5" style:background-color={preview.grid}>
		{#each [code, text] as lines, index (index)}
			<span
				class="flex flex-1 flex-col gap-1 overflow-hidden rounded-chip"
				style:background-color={preview.surface}
			>
				<span
					class="h-1.5 shrink-0"
					style:background-color={preview.menu}
				></span>
				{#each lines as line, row (row)}
					<span
						class={["ml-1 h-0.5 shrink-0 rounded-chip", line.width]}
						style:background-color={line.colour}
					></span>
				{/each}
			</span>
		{/each}
	</span>
</span>
