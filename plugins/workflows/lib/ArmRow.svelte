<script lang="ts">
import type { TriggerEntry } from "@yaa/contracts/workflow-run";
import { Switch } from "@yaa/ui";
import { armState } from "../triggers.ts";

// Arming a workflow in one project: armed or not, and whether its runs push
// without asking first.
let {
	entry,
	label,
	onarm,
}: {
	entry: TriggerEntry;
	label: string;
	onarm: (armed: boolean, pushWithoutAsking: boolean) => void;
} = $props();
const state = $derived(armState(entry));
</script>

<div class="arm">
	<span class="name">{label}</span>
	<span class="state" class:warn={state.tone === "warn"} title={state.label}
		>{state.label}</span
	>
	{#if entry.armed}
		<span class="push">
			Push without asking
			<Switch
				checked={entry.pushWithoutAsking}
				label="Push without asking in {label}"
				onchange={(push) => onarm(true, push)}
			/>
		</span>
	{/if}
	<Switch
		checked={entry.armed}
		disabled={!entry.armed && entry.blocked !== null}
		label="Armed in {label}"
		onchange={(armed) => onarm(armed, entry.pushWithoutAsking)}
	/>
</div>

<style>
.arm {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--spacing-2);
	min-width: 0;
}
.name {
	flex: none;
	color: var(--color-text);
	font-size: var(--text-sm);
}
.state {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.warn {
	color: var(--color-state-attention);
}
.push {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-1_5);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
</style>
