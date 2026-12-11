<script lang="ts">
import Archive from "@lucide/svelte/icons/archive";
import FileText from "@lucide/svelte/icons/file-text";
import GitBranch from "@lucide/svelte/icons/git-branch";
import MessageCircle from "@lucide/svelte/icons/message-circle";
import Trash2 from "@lucide/svelte/icons/trash-2";
import TriangleAlert from "@lucide/svelte/icons/triangle-alert";
import X from "@lucide/svelte/icons/x";
import { Icon, IconButton, type IconSource, Kbd, Modal } from "@yaa/ui";
import { choiceForKey, type DeleteItem } from "./archive-or-delete.ts";
import EndCard from "./EndCard.svelte";
import type { WorktreeEndController } from "./worktree-end.svelte.ts";

// The Archive or delete dialog (docs/spec/02-worktrees.md, Archive and
// delete): two answers in fixed places, each with its own key. Focus starts
// on the close button, so Enter makes no choice.
let { end }: { end: WorktreeEndController } = $props();

const itemIcons: Record<DeleteItem["kind"], IconSource> = {
	loss: TriangleAlert,
	files: FileText,
	chats: MessageCircle,
	branch: GitBranch,
};
const chipTones = {
	done: "bg-state-done/12 text-state-done",
	running: "bg-state-running/12 text-state-running",
	muted: "bg-raised text-text-soft",
};
</script>

{#if end.choices}
	{@const choices = end.choices}
	{@const card = choices.delete}
	{@const deleteKeys =
		card.kind === "ready" && card.lossy ? ["Shift", "D"] : ["D"]}
	<!-- The keys act wherever focus is in the dialog. -->
	<Modal
		label={choices.title}
		size="small"
		onclose={end.close}
		onkeydown={(event) => {
			const choice = choiceForKey(choices, event);
			if (choice === undefined) return;
			event.preventDefault();
			end.choose(choice);
		}}
	>
		<div>
			<div class="flex items-center gap-2 px-4 pt-3.5 pb-1.5">
				<h2 class="min-w-0 truncate text-lg font-semibold">{choices.title}</h2>
				<span class="ml-auto"
					><IconButton icon={X} label="Cancel" onclick={end.close} /></span
				>
			</div>
			<div class="flex flex-wrap gap-2 px-4 pb-3.5">
				{#each choices.chips as chip (chip.text)}
					<span
						class={[
							"rounded-chip px-1.5 text-xs leading-tight",
							chipTones[chip.tone],
						]}
						>{chip.text}</span
					>
				{/each}
			</div>
			<div
				class={[
					"grid gap-3 px-4 pb-3.5",
					choices.archive ? "grid-cols-2" : "grid-cols-1",
				]}
			>
				{#if choices.archive}
					<EndCard
						icon={Archive}
						title="Archive"
						keys={["A"]}
						tone="keep"
						suggested={choices.suggested === "archive"}
						onclick={() => end.choose("archive")}
					>
						<span class="text-sm text-text-soft"
							>Put it away. Agents and terminals stop; everything else is
							kept.</span
						>
						<span class="mt-auto text-xs text-text-muted"
							>Restore any time from Archived in the left menu. Chats pick up
							where they left off.</span
						>
					</EndCard>
				{/if}
				<EndCard
					icon={Trash2}
					title="Delete"
					keys={deleteKeys}
					tone="delete"
					suggested={choices.suggested === "delete"}
					disabled={card.kind !== "ready"}
					onclick={() => end.choose("delete")}
				>
					{#if card.kind === "checking"}
						<span class="text-sm text-text-soft"
							>Checking what deleting would lose…</span
						>
					{:else if card.kind === "failed"}
						<span class="text-sm text-state-error">{card.problem}</span>
					{:else}
						<span class="text-xs tracking-wide text-text-muted uppercase"
							>{card.heading}</span
						>
						<ul class="flex flex-col text-sm">
							{#each card.items as item (item.text)}
								<li
									class={[
										"flex items-center gap-1.5",
										item.kind === "loss"
											? "text-state-attention"
											: "text-text-soft",
									]}
								>
									<Icon
										icon={itemIcons[item.kind]}
										class="size-3.5 shrink-0 {item.kind === "loss"
											? ""
											: "text-text-muted"}"
									/>
									{item.text}
								</li>
							{/each}
						</ul>
						<span class="mt-auto text-xs text-text-muted">{card.note}</span>
					{/if}
				</EndCard>
			</div>
			<div
				class="flex items-center gap-3.5 border-t border-border-strong bg-surface px-4 py-2 text-xs text-text-muted"
			>
				{#if choices.archive}
					<span class="flex items-center gap-1.5"
						><Kbd keys={["A"]} /> archive</span
					>
				{/if}
				{#if card.kind === "ready"}
					<span class="flex items-center gap-1.5"
						><Kbd keys={deleteKeys} />
						{card.lossy ? "delete and lose work" : "delete"}</span
					>
				{/if}
				<span class="flex items-center gap-1.5"
					><Kbd keys={["Esc"]} /> cancel</span
				>
			</div>
		</div>
	</Modal>
{/if}
