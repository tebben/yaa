<script lang="ts">
import {
	Circle,
	CircleCheck,
	CircleX,
	Hand,
	LoaderCircle,
	type LucideIcon,
} from "@lucide/svelte";
import type { WorktreeState } from "@yaa/contracts/worktree-state";

// A run's or a step's state as a glyph in its colour, the shape telling it
// without the colour: a turning arc while running, a hand while it waits on
// you, a cross on failure, a check when done, a ring otherwise.
let { tone, size = 14 }: { tone: WorktreeState; size?: number } = $props();

const icons: Record<WorktreeState, LucideIcon> = {
	running: LoaderCircle,
	attention: Hand,
	unread: Hand,
	error: CircleX,
	done: CircleCheck,
	idle: Circle,
};
const Glyph = $derived(icons[tone]);
</script>

<span class="glyph {tone}" aria-hidden="true">
	<Glyph {size} class={tone === "running" ? "yaa-spin" : undefined} />
</span>

<style>
.glyph {
	display: inline-flex;
	flex: none;
}
.running {
	color: var(--color-state-running);
}
.attention,
.unread {
	color: var(--color-state-attention);
}
.error {
	color: var(--color-state-error);
}
.done {
	color: var(--color-state-done);
}
.idle {
	color: var(--color-state-idle);
}
</style>
