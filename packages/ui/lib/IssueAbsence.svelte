<script lang="ts">
import CircleDot from "@lucide/svelte/icons/circle-dot";
import Lock from "@lucide/svelte/icons/lock";
import Settings from "@lucide/svelte/icons/settings";
import Button from "./Button.svelte";
import Icon from "./Icon.svelte";
import type { IconSource } from "./icon-source.ts";
import type { Absence } from "./issue-absence.ts";
import NoticeCard from "./NoticeCard.svelte";

// Why a panel shows no issue (see issue-absence.ts). Without a tracker, a
// button for each one the project can choose (`trackers`, `onpick`) and
// one to its settings (`onchoose`). The buttons are left out where they
// would lead nowhere.
let {
	absence,
	trackers = [],
	onpick,
	onchoose,
	onsignin,
}: {
	absence: Exclude<Absence, { kind: "loading" }>;
	trackers?: readonly { id: string; title: string; icon?: IconSource }[];
	onpick?: ((tracker: string) => void) | undefined;
	onchoose?: (() => void) | undefined;
	onsignin: () => void;
} = $props();
</script>

{#if absence.kind === "none"}
	<NoticeCard
		icon={CircleDot}
		title="No issue tracker set up"
		text="Choose where this project's issues come from."
	>
		{#if onpick && trackers.length > 0}
			<div class="flex flex-wrap justify-center gap-2">
				{#each trackers as tracker (tracker.id)}
					<Button onclick={() => onpick(tracker.id)}>
						<Icon icon={tracker.icon ?? CircleDot} class="size-3.5" />
						{tracker.title}
					</Button>
				{/each}
			</div>
		{/if}
		{#if onchoose}
			<Button onclick={onchoose}>
				<Icon icon={Settings} class="size-3.5" />
				Open project settings
			</Button>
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
		<Button variant="primary" onclick={onsignin}>Sign in</Button>
	</NoticeCard>
{:else}
	<NoticeCard
		icon={CircleDot}
		title="Could not read the issues"
		text={absence.problem}
	/>
{/if}
