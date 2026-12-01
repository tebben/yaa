<script lang="ts">
import GitMerge from "@lucide/svelte/icons/git-merge";
import GitPullRequest from "@lucide/svelte/icons/git-pull-request";
import GitPullRequestClosed from "@lucide/svelte/icons/git-pull-request-closed";
import GitPullRequestDraft from "@lucide/svelte/icons/git-pull-request-draft";
import type { ChangeRequestState } from "@yaa/contracts/source-control";
import Icon from "./Icon.svelte";

// A change request's state as an icon in its colour: green open, muted draft,
// purple merged, red closed. Each state has its own shape as well.
let {
	state,
	class: className,
}: { state: ChangeRequestState; class?: string | undefined } = $props();

const looks = {
	open: { icon: GitPullRequest, tone: "text-tone-green" },
	draft: { icon: GitPullRequestDraft, tone: "text-text-muted" },
	merged: { icon: GitMerge, tone: "text-tone-purple" },
	closed: { icon: GitPullRequestClosed, tone: "text-tone-red" },
} as const;
const look = $derived(looks[state]);
</script>

<Icon icon={look.icon} class={`${look.tone} ${className ?? ""}`} />
