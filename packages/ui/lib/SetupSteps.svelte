<script lang="ts">
import Circle from "@lucide/svelte/icons/circle";
import CircleAlert from "@lucide/svelte/icons/circle-alert";
import CircleCheck from "@lucide/svelte/icons/circle-check";
import Icon from "./Icon.svelte";

// What setting something up takes, one step a line: done, needing the user
// now, or still to come.
let {
	steps,
}: {
	steps: readonly { label: string; state: "done" | "now" | "later" }[];
} = $props();
const icons = { done: CircleCheck, now: CircleAlert, later: Circle };
const tones = {
	done: "text-state-done",
	now: "text-state-attention",
	later: "",
};
</script>

<ul class="flex flex-col gap-2 rounded-panel bg-menu px-3 py-2 text-left">
	{#each steps as step (step.label)}
		<li
			class={[
				"flex items-center gap-2",
				step.state === "later" ? "text-text-muted" : "text-text",
			]}
		>
			<Icon icon={icons[step.state]} class={`size-4 ${tones[step.state]}`} />
			{step.label}
		</li>
	{/each}
</ul>
