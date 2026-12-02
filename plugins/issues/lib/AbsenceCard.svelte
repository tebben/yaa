<script lang="ts">
import CircleDot from "@lucide/svelte/icons/circle-dot";
import Lock from "@lucide/svelte/icons/lock";
import { Button, Icon } from "@yaa/ui";
import type { Absence } from "../absence.ts";

// Why the panel shows no issue: one centred card, as an empty view is. The
// buttons are left out where they would lead nowhere.
let {
	absence,
	onchoose,
	onsignin,
}: {
	absence: Exclude<Absence, { kind: "loading" }>;
	onchoose?: (() => void) | undefined;
	onsignin: () => void;
} = $props();
</script>

<div class="card" role="status">
	<span class="icon">
		<Icon
			icon={absence.kind === "signed-out" ? Lock : CircleDot}
			class="size-4"
		/>
	</span>
	{#if absence.kind === "none"}
		<strong>No issue tracker</strong>
		<p>Choose where this project's issues are.</p>
		{#if onchoose}
			<Button variant="primary" onclick={onchoose}>Choose a tracker</Button>
		{/if}
	{:else if absence.kind === "no-issue"}
		<strong>Not started from an issue</strong>
		<p>Start a worktree from an issue to follow it here.</p>
	{:else if absence.kind === "signed-out"}
		<strong>The tracker is signed out</strong>
		<p>Sign in to read and change its issues.</p>
		<Button variant="primary" onclick={onsignin}>Open Connectors</Button>
	{:else}
		<strong>Could not read the issues</strong>
		<p>{absence.problem}</p>
	{/if}
</div>

<style>
.card {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: var(--spacing-2);
	padding: var(--spacing-4);
	text-align: center;
}
.icon {
	display: flex;
	align-items: center;
	justify-content: center;
	width: calc(var(--spacing-control) + var(--spacing-1));
	height: calc(var(--spacing-control) + var(--spacing-1));
	border-radius: var(--radius-control);
	background: var(--color-accent-soft);
	color: var(--color-accent);
}
strong {
	color: var(--color-text);
	font-weight: var(--font-weight-medium);
}
p {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
</style>
