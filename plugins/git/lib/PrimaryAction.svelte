<script lang="ts">
import ArrowDown from "@lucide/svelte/icons/arrow-down";
import ArrowUp from "@lucide/svelte/icons/arrow-up";
import Check from "@lucide/svelte/icons/check";
import CloudUpload from "@lucide/svelte/icons/cloud-upload";
import GitMerge from "@lucide/svelte/icons/git-merge";
import GitPullRequest from "@lucide/svelte/icons/git-pull-request";
import LoaderCircle from "@lucide/svelte/icons/loader-circle";
import RefreshCw from "@lucide/svelte/icons/refresh-cw";
import { Button, Icon } from "@yaa/ui";
import type { FootAction } from "./foot-action.ts";
import type { GitPanelController } from "./git-panel.svelte.ts";

// The foot's one main button: the branch's next step, the same one the pull
// request panel offers. Its icon turns while it runs.
let { git }: { git: GitPanelController } = $props();
const icons: Record<FootAction["kind"], typeof Check> = {
	commit: Check,
	publish: CloudUpload,
	push: ArrowUp,
	forcePush: ArrowUp,
	pull: ArrowDown,
	pullAndPush: RefreshCw,
	request: GitPullRequest,
	merge: GitMerge,
	finish: Check,
};
const action = $derived(git.action);
const running = $derived(
	action.kind === "commit"
		? git.committing
		: git.repo.task !== null && git.repo.task.kind !== "fetch",
);
const disabled = $derived(
	action.kind === "commit" ? !git.canCommit : git.repo.busy,
);

const run = () => {
	switch (action.kind) {
		case "commit":
			git.commit();
			return;
		case "request":
			git.progress.compose();
			return;
		case "merge":
			git.progress.merge();
			return;
		case "finish":
			git.progress.finish();
			return;
		default:
			if (action.sync !== undefined) git.branch.sync(action.sync);
	}
};
</script>

<Button
	variant="primary"
	{disabled}
	title={action.kind === "commit"
		? undefined
		: action.sync === undefined
			? undefined
			: git.keysFor("git.sync").join(", ")}
	onclick={run}
>
	<Icon
		icon={running ? LoaderCircle : icons[action.kind]}
		spin={running}
		class="size-3.5"
	/>
	<span class="label">{action.label}</span>
</Button>

<style>
.label {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
</style>
