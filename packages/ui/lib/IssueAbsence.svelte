<script lang="ts">
import CircleDot from "@lucide/svelte/icons/circle-dot";
import Lock from "@lucide/svelte/icons/lock";
import Button from "./Button.svelte";
import Icon from "./Icon.svelte";
import type { Absence } from "./issue-absence.ts";
import NoticeCard from "./NoticeCard.svelte";

// Why a panel shows no issue (see issue-absence.ts). The buttons are left out where they would
// lead nowhere.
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

{#if absence.kind === "none"}
	<NoticeCard
		icon={CircleDot}
		title="No issue tracker"
		text="Choose where this project's issues are."
	>
		{#if onchoose}
			<Button variant="primary" onclick={onchoose}>Choose a tracker</Button>
		{/if}
	</NoticeCard>
{:else if absence.kind === "no-issue"}
	<p
		class="bar"
		role="status"
		title="Start a worktree from an issue to follow it here."
	>
		<Icon icon={CircleDot} class="size-3.5 shrink-0" />
		<span class="text">No issue linked</span>
	</p>
{:else if absence.kind === "signed-out"}
	<NoticeCard
		icon={Lock}
		title="The tracker is signed out"
		text="Sign in to read and change its issues."
	>
		<Button variant="primary" onclick={onsignin}>Open Connectors</Button>
	</NoticeCard>
{:else}
	<NoticeCard
		icon={CircleDot}
		title="Could not read the issues"
		text={absence.problem}
	/>
{/if}

<style>
.bar {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	height: var(--spacing-panel-header);
	padding: 0 var(--spacing-3);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	line-height: var(--leading-tight);
}
.text {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
</style>
