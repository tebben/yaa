import {
	type Artifact,
	latestArtifacts,
	writtenOutside,
} from "@yaa/contracts/artifacts";
import type { TranscriptItem } from "./transcript.ts";

// What the chat shelf lists of the agent's files outside the code: each
// artifact as its latest version, and the files written outside the worktree
// that were not published.
export type ChatArtifacts = { artifacts: Artifact[]; outside: string[] };

export const chatArtifacts = (
	items: readonly TranscriptItem[],
	root: string,
): ChatArtifacts => {
	const published = items.flatMap((item) =>
		item.kind === "artifact" ? [item.artifact] : [],
	);
	const calls = items.flatMap((item) =>
		item.kind === "tool"
			? [
					{
						kind: item.tool,
						completed: item.status === "completed",
						locations: item.locations,
						output: item.output,
					},
				]
			: [],
	);
	return {
		artifacts: latestArtifacts(published),
		outside: writtenOutside(
			calls,
			new Set(published.map(({ source }) => source)),
			root,
		),
	};
};
