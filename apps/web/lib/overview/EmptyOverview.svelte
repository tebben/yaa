<script lang="ts">
import { LayoutDashboard, Plus, RotateCcw } from "@lucide/svelte";
import { Button, Icon, Kbd } from "@yaa/ui";

// What a project's overview shows when all of its panels are closed.
let {
	shortcut,
	onadd,
	onreset,
}: {
	shortcut: readonly string[] | undefined;
	onadd: () => void;
	onreset: () => void;
} = $props();
</script>

<div
	class="flex size-full flex-col items-center justify-center gap-3 overflow-auto rounded-panel border border-dashed border-border-strong bg-surface p-4 text-center"
>
	<span class="rounded-overlay bg-accent-soft p-3.5 text-accent">
		<Icon icon={LayoutDashboard} class="size-6" />
	</span>
	<h2 class="text-heading font-semibold text-text">Set up overview</h2>
	<p class="max-w-reading text-text-soft">
		Add the panels you want on this project's overview, or restore the default
		layout.
	</p>
	<div class="mt-2 flex flex-wrap items-center justify-center gap-2">
		<Button variant="primary" onclick={onadd}>
			<Icon icon={Plus} class="size-4" />
			Add panel
		</Button>
		{#if shortcut}
			<Kbd keys={shortcut} />
		{/if}
		<Button onclick={onreset}>
			<Icon icon={RotateCcw} class="size-4" />
			Restore default
		</Button>
	</div>
</div>
