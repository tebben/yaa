<script lang="ts">
import Bookmark from "@lucide/svelte/icons/bookmark";
import Bug from "@lucide/svelte/icons/bug";
import CircleDot from "@lucide/svelte/icons/circle-dot";
import ListTree from "@lucide/svelte/icons/list-tree";
import SquareCheck from "@lucide/svelte/icons/square-check";
import Zap from "@lucide/svelte/icons/zap";
import { Icon } from "@yaa/ui";

// A ticket's type as an icon in its colour: a bug is red, a story green, a
// task blue, an epic purple, and a type the site made up a plain dot.
let { type }: { type: string } = $props();

const KINDS: Record<string, { icon: typeof Bug; tone: string }> = {
	bug: { icon: Bug, tone: "red" },
	story: { icon: Bookmark, tone: "green" },
	task: { icon: SquareCheck, tone: "blue" },
	"sub-task": { icon: ListTree, tone: "cyan" },
	subtask: { icon: ListTree, tone: "cyan" },
	epic: { icon: Zap, tone: "purple" },
};
const kind = $derived(
	KINDS[type.toLowerCase()] ?? { icon: CircleDot, tone: "neutral" },
);
</script>

<span class="type" style:color={`var(--color-tone-${kind.tone})`} title={type}>
	<Icon icon={kind.icon} class="size-4" />
</span>

<style>
.type {
	display: inline-flex;
	flex: none;
}
</style>
