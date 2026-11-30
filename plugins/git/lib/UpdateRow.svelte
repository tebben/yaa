<script lang="ts">
import { Menu } from "@yaa/ui";
import type { GitPanelController } from "./git-panel.svelte.ts";
import { updateChoices } from "./sync.ts";

// Shown while the branch lacks commits of the default branch: how to take
// them in, and the other branches.
let { git }: { git: GitPanelController } = $props();
let open = $state(false);
const repo = $derived(git.repo.state);
const base = $derived(
	repo?.operation === null && repo.base && repo.base.behind > 0
		? repo.base
		: undefined,
);
const choices = $derived(
	repo && base ? updateChoices(repo, git.repo.updateSetting, base.name) : [],
);
const items = $derived([
	...choices.map(({ method, label, description }) => ({
		value: method,
		label,
		description,
	})),
	{ value: "otherMerge", label: "Merge another branch…" },
	{ value: "otherRebase", label: "Rebase onto another branch…" },
]);

const select = (value: string) => {
	if (value === "otherMerge") git.branch.pick("merge");
	else if (value === "otherRebase") git.branch.pick("rebase");
	else {
		const choice = choices.find(({ method }) => method === value);
		if (base && choice) git.branch.update(choice.method, base.name);
	}
};
</script>

{#if base}
	<div class="row">
		<span class="behind">
			{base.behind}
			{base.behind === 1 ? "commit" : "commits"}
			behind <span class="name">{base.name}</span>
		</span>
		<Menu
			text="Update"
			label={`Update from ${base.name}`}
			{items}
			value=""
			side="bottom"
			{open}
			onopenchange={(next) => (open = next)}
			onselect={select}
		/>
	</div>
{/if}

<style>
.row {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-2);
	min-height: var(--spacing-panel-header);
	padding: 0 var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
	color: var(--color-text-soft);
	font-size: var(--text-sm);
}

.behind {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.name {
	font-family: var(--font-mono);
}
</style>
