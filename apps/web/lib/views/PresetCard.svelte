<script lang="ts">
import type { Preset } from "./view-list.ts";

// A preset to start a view with, drawn as its columns of panels.
let { preset, onclick }: { preset: Preset; onclick: () => void } = $props();
</script>

<button
	type="button"
	class="flex w-field flex-col gap-2 rounded-panel border border-border-strong p-2 outline-focus hover:bg-hover focus-visible:bg-hover focus-visible:outline-1"
	{onclick}
>
	<span class="flex h-panel-header gap-0.5" aria-hidden="true">
		{#each preset.columns as column, index (index)}
			<span
				class="flex min-w-0 basis-0 flex-col gap-0.5"
				style:flex-grow={column.width}
			>
				{#each column.panels as panel (panel.kind)}
					<span
						class="basis-0 rounded-chip bg-border-strong"
						style:flex-grow={panel.height}
					></span>
				{/each}
			</span>
		{/each}
	</span>
	<span class="font-medium">{preset.title}</span>
</button>
