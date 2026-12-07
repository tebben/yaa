import type { Artifact } from "@yaa/contracts/artifacts";
import type { Session } from "./sessions.svelte.ts";

// Which artifacts open as they arrive (the `chat.openArtifacts` setting).
export type OpenArtifacts = "first" | "every" | "never";

// Opens the artifacts the chat on screen publishes, as the setting says:
// those that arrive while it shows, not those its history holds. Call while
// the component sets up.
export const createArtifactOpener = ({
	session,
	setting,
	open,
}: {
	session(): Session | undefined;
	setting(): OpenArtifacts;
	open(artifact: Artifact): void;
}) => {
	// How many artifact versions of each chat were there or opened.
	const handled = new Map<string, number>();

	$effect(() => {
		const shown = session();
		if (shown === undefined) return;
		const published = shown.transcript.items.flatMap((item) =>
			item.kind === "artifact" ? [item.artifact] : [],
		);
		const before = handled.get(shown.id);
		handled.set(shown.id, published.length);
		if (before === undefined) return;
		const which = setting();
		for (const artifact of published.slice(before)) {
			if (which === "every" || (which === "first" && artifact.version === 1)) {
				open(artifact);
			}
		}
	});
};
