import {
	CircleDot,
	Folder,
	FolderSync,
	GitPullRequest,
	MessagesSquare,
	Plug,
} from "@lucide/svelte";
import type { KbSource } from "@yaa/contracts/kb";

// The icon a source shows: a folder read once or kept in sync, a project's
// issues or change requests, a messages channel, or a plugin's source.
export const sourceIcon = (source: Pick<KbSource, "kind" | "mode">) =>
	({
		folder: source.mode === "watch" ? FolderSync : Folder,
		issues: CircleDot,
		requests: GitPullRequest,
		messages: MessagesSquare,
		plugin: Plug,
	})[source.kind];
