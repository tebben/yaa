<script lang="ts">
import ArrowDownToLine from "@lucide/svelte/icons/arrow-down-to-line";
import ArrowUpFromLine from "@lucide/svelte/icons/arrow-up-from-line";
import ChevronDown from "@lucide/svelte/icons/chevron-down";
import ChevronRight from "@lucide/svelte/icons/chevron-right";
import Trash from "@lucide/svelte/icons/trash-2";
import type { GitStash } from "@yaa/contracts/git";
import { Icon, IconButton } from "@yaa/ui";
import ChangeMark from "./ChangeMark.svelte";
import { commitTarget } from "./commit-target.ts";
import FileName from "./FileName.svelte";
import type { GitPanelController } from "./git-panel.svelte.ts";
import ListRow from "./ListRow.svelte";
import { stashFileKey } from "./stashes.svelte.ts";

// A stash, with what can be done with it, and unfolded the files it changes.
let { git, stash }: { git: GitPanelController; stash: GitStash } = $props();
const files = $derived(git.stashes.filesOf(stash.hash));
const apply = (drop: boolean) =>
	void git.repo.run({ kind: "stashApply", stash: stash.hash, drop });
const askDrop = () =>
	git.ask({
		title: `Drop the stash "${stash.message}"?`,
		action: "Drop",
		run: () => void git.repo.run({ kind: "stashDrop", stash: stash.hash }),
	});
</script>

<ListRow
	title={`${stash.message}\n${stash.branch ?? "no branch"} · ${new Date(stash.at).toLocaleString(undefined, { hourCycle: "h23" })}`}
	aria-expanded={files !== undefined}
	data-section="stashes"
	data-path={stash.hash}
	onclick={() => git.stashes.toggleStash(stash.hash)}
>
	<Icon icon={files ? ChevronDown : ChevronRight} class="size-3.5 shrink-0" />
	<span class="message">{stash.message}</span>
	{#if git.stashes.all && stash.branch}
		<span class="branch">{stash.branch}</span>
	{/if}
	{#snippet actions()}
		<IconButton
			size="row"
			icon={ArrowDownToLine}
			label="Apply, and keep the stash"
			disabled={git.repo.busy}
			onclick={() => apply(false)}
		/>
		<IconButton
			size="row"
			icon={ArrowUpFromLine}
			label="Pop: apply, and drop the stash"
			disabled={git.repo.busy}
			onclick={() => apply(true)}
		/>
		<IconButton
			size="row"
			icon={Trash}
			label="Drop the stash"
			disabled={git.repo.busy}
			onclick={askDrop}
		/>
	{/snippet}
</ListRow>
{#if files}
	<ul>
		{#each files as file (stashFileKey(file))}
			<li>
				<ListRow
					depth={2}
					title={file.path}
					data-section="stashes"
					data-path={stashFileKey(file)}
					onclick={(event) =>
						git.openDocument({
							target: commitTarget(file),
							focus: event.detail === 0,
						})}
					ondblclick={() =>
						git.openDocument({ target: commitTarget(file), keep: true })}
				>
					<FileName path={file.path} />
					{#snippet mark()}
						<ChangeMark status={file.status} />
					{/snippet}
				</ListRow>
			</li>
		{/each}
	</ul>
{/if}

<style>
.message {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
}

.branch {
	flex: 0 1 auto;
	overflow: hidden;
	color: var(--color-text-muted);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
	text-overflow: ellipsis;
}
</style>
