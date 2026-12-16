import {
	CircleCheck,
	CircleDot,
	Cloud,
	Folder,
	FolderSync,
	GitMerge,
	GitPullRequest,
	GitPullRequestClosed,
	MessagesSquare,
	Plug,
} from "@lucide/svelte";
import type { KbSource } from "@yaa/contracts/kb";

// The icon a source shows: a folder read once or kept in sync, a drive's
// folder, a project's
// issues or change requests, a messages channel, or a plugin's source.
export const sourceIcon = (source: Pick<KbSource, "kind" | "mode">) =>
	({
		folder: source.mode === "watch" ? FolderSync : Folder,
		files: Cloud,
		issues: CircleDot,
		requests: GitPullRequest,
		messages: MessagesSquare,
		plugin: Plug,
	})[source.kind];

// The icon and colour of one issue or change request by its state, as the
// forge shows it: open green, merged or done purple, closed unmerged red.
export const itemIcon = (kind: KbSource["kind"], state: string | null) => {
	if (kind === "issues") {
		return state === "closed"
			? { icon: CircleCheck, tone: "var(--color-tone-purple)" }
			: { icon: CircleDot, tone: "var(--color-tone-green)" };
	}
	if (state === "merged") {
		return { icon: GitMerge, tone: "var(--color-tone-purple)" };
	}
	if (state === "closed") {
		return { icon: GitPullRequestClosed, tone: "var(--color-state-error)" };
	}
	return { icon: GitPullRequest, tone: "var(--color-tone-green)" };
};
