<script lang="ts">
import { Button, RequestIcon } from "@yaa/ui";
import type { RequestsController } from "./requests.svelte.ts";

// Offered once a worktree's request is merged, which marked the worktree done
// (docs/spec/06-git-review-pr.md). Above the footer, as the leader menu is,
// without taking the keyboard.
let {
	requests,
	onfinish,
}: {
	requests: RequestsController;
	// Starts finishing the worktree.
	onfinish: (project: string, worktree: string) => void;
} = $props();
</script>

{#if requests.offer}
	{@const offer = requests.offer}
	<div
		class="pointer-events-none fixed inset-0 z-40 flex items-end justify-end px-panel-gap pt-header pb-footer"
	>
		<div
			class="pointer-events-auto my-panel-gap flex w-key-menu gap-2.5 rounded-overlay border border-border-strong bg-overlay p-3 shadow-overlay"
			role="status"
		>
			<RequestIcon state="merged" class="mt-0.5 size-4" />
			<div class="flex min-w-0 flex-1 flex-col gap-1">
				<p class="font-medium text-text">#{offer.number} was merged</p>
				<p class="text-sm text-text-soft">
					<span class="font-mono">{offer.branch}</span> is marked done. Finish
					it to remove its folder and branch?
				</p>
				<div class="mt-1.5 flex gap-2">
					<Button
						variant="primary"
						onclick={() => {
							requests.dismiss(offer.worktree);
							onfinish(offer.project, offer.worktree);
						}}
						>Finish worktree</Button
					>
					<Button onclick={() => requests.dismiss(offer.worktree)}
						>Not now</Button
					>
				</div>
			</div>
		</div>
	</div>
{/if}
