<script lang="ts">
import type { DetailLayer } from "./settings-layers.ts";

// One layer of a setting in the details: its name, its file, and its value
// or that it sets none; the one in use on the accent's soft tint, the ones
// it overrides struck through.
let { row, value }: { row: DetailLayer; value: string | undefined } = $props();
</script>

<li
	class={[
		"flex items-center gap-2.5 rounded-control px-2.5 py-1.5",
		row.inUse && "bg-accent-soft",
	]}
>
	<span
		class={[
			"size-2 shrink-0 rounded-full border",
			row.inUse
				? "border-accent bg-accent"
				: value === undefined
					? "border-dashed border-border-strong"
					: "border-text-muted",
		]}
		aria-hidden="true"
	></span>
	<span class="min-w-0 flex-1">
		<span
			class={[
				"flex gap-1.5 text-xs",
				row.inUse ? "font-medium text-text" : "text-text-soft",
			]}
		>
			{row.title}
			{#if row.name !== undefined}
				<span class="truncate font-mono font-normal text-text-muted"
					>{row.name}</span
				>
			{/if}
			{#if row.inUse}
				<span class="sr-only">, in use</span>
			{/if}
		</span>
		<!-- Cut from the start, so that the file's name shows. -->
		<span
			class="block truncate text-left font-mono text-2xs text-text-soft [direction:rtl]"
			title={row.where}
			><bdi>{row.where}</bdi></span
		>
	</span>
	<span
		class={[
			"max-w-1/2 truncate text-xs",
			row.inUse
				? "font-medium text-text"
				: value === undefined
					? "text-text-muted"
					: "text-text-muted line-through",
		]}
	>
		{value ?? "not set"}
	</span>
</li>
