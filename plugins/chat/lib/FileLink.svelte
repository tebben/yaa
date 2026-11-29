<script lang="ts">
import type { Snippet } from "svelte";
import type { TranscriptView } from "./transcript-view.svelte.ts";

// A file of the worktree named in an agent's markdown, which opens in the
// editor. A link and not a button, so a long path wraps with the text.
let {
	file,
	view,
	title,
	children,
}: {
	file: { path: string; line?: number | undefined };
	view: TranscriptView;
	title?: string | undefined;
	children: Snippet;
} = $props();
</script>

<a
	class="file"
	href={file.path}
	{title}
	onclick={(event) => {
		event.preventDefault();
		view.openFile(file.path, file.line);
	}}
>
	{@render children()}
</a>
