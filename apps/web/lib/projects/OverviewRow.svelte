<script lang="ts">
import LayoutDashboard from "@lucide/svelte/icons/layout-dashboard";

// The first row under a project in the project tree: its overview, in the
// worktrees' mono, with a muted dashboard icon where their state glyph is
// (docs/design/ui.md).
let { selected, onselect }: { selected: boolean; onselect: () => void } =
	$props();
</script>

<li
	class={[
		"yaa-row flex h-control items-center pr-2.5",
		selected && "yaa-row-selected",
	]}
>
	<button
		type="button"
		class={[
			"flex h-full min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left font-mono text-sm outline-none",
			selected ? "text-text" : "text-text-soft",
		]}
		aria-current={selected || undefined}
		data-focus-entry={selected ? "" : undefined}
		onclick={onselect}
	>
		<svg
			class="h-control w-graph shrink-0 overflow-visible text-text-muted"
			viewBox="0 0 42 26"
			aria-hidden="true"
		>
			<path class="stroke-border-strong" d="M13.5 0V26" fill="none" />
			<LayoutDashboard x="28" y="8" width="10" height="10" />
		</svg>
		overview
	</button>
</li>
