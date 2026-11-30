<script lang="ts">
import type { View } from "@yaa/contracts/views";
import { ViewButton } from "@yaa/ui";

// The worktree's views at the end of the header, by number
// (docs/decisions/0069).
let {
	views,
	current,
	shortcut,
	onshow,
}: {
	views: readonly View[];
	current: string | undefined;
	shortcut: (position: number) => readonly string[] | undefined;
	onshow: (id: string) => void;
} = $props();
</script>

<nav class="ml-auto flex shrink-0 items-center gap-1 pl-3" aria-label="Views">
	{#each views as view, position (view.id)}
		<ViewButton
			number={position + 1}
			name={view.name}
			shortcut={shortcut(position)}
			current={view.id === current}
			onclick={() => onshow(view.id)}
		/>
	{/each}
</nav>
