<script lang="ts">
import CircleDot from "@lucide/svelte/icons/circle-dot";
import Lock from "@lucide/svelte/icons/lock";
import Button from "./Button.svelte";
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
	<NoticeCard
		icon={CircleDot}
		title="Not started from an issue"
		text="Start a worktree from an issue to follow it here."
	/>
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
