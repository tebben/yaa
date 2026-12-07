<script lang="ts">
import type { CommitDetails, LogCommit } from "@yaa/contracts/git";
import { age } from "./commit-text.ts";
import LineCounts from "./LineCounts.svelte";

// Who made a commit and when, what it changes and where it is.
let {
	commit,
	details,
	now,
}: {
	commit: LogCommit;
	details: CommitDetails | undefined;
	now: number;
} = $props();
const when = (at: number) =>
	`${new Date(at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short", hourCycle: "h23" })} · ${age(at, now)}`;
const total = (side: "added" | "removed") =>
	details?.files.reduce((sum, file) => sum + (file[side] ?? 0), 0);
</script>

<dl>
	<dt>Author</dt>
	<dd>{commit.author}</dd>
	<dt>Date</dt>
	<dd>{when(commit.authoredAt)}</dd>
	{#if details &&
		(details.committer !== commit.author ||
			details.committedAt !== commit.authoredAt)}
		<dt>Committer</dt>
		<dd>{details.committer}, {when(details.committedAt)}</dd>
	{/if}
	{#if details}
		<dt>Changes</dt>
		<dd>
			{details.files.length}
			{details.files.length === 1 ? "file" : "files"}
			<LineCounts added={total("added")} removed={total("removed")} />
		</dd>
	{/if}
	{#if commit.refs.length > 0}
		<dt>Branches</dt>
		<dd class="mono">{commit.refs.map(({ name }) => name).join(", ")}</dd>
	{/if}
	{#if commit.parents.length > 0}
		<dt>{commit.parents.length === 1 ? "Parent" : "Parents"}</dt>
		<dd class="mono">
			{commit.parents.map((hash) => hash.slice(0, 7)).join(", ")}
		</dd>
	{/if}
	<dt>Remote</dt>
	<dd>
		{commit.place === "local"
			? "Not pushed"
			: commit.place === "remote"
				? "Not pulled"
				: "Here and on the remote"}
	</dd>
</dl>

<style>
dl {
	display: grid;
	grid-template-columns: auto 1fr;
	gap: var(--spacing-0_5) var(--spacing-3);
}

dt {
	color: var(--color-text-muted);
}

dd {
	min-width: 0;
}

.mono {
	font-family: var(--font-mono);
}
</style>
