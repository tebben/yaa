<script lang="ts">
import type { ComponentProps } from "svelte";
import ActivityLine from "./ActivityLine.svelte";
import {
	activityLabel,
	draftsLabel,
	promptPlaceholder,
} from "./agent-status.ts";
import ChatShelf from "./ChatShelf.svelte";
import ComposerBar from "./ComposerBar.svelte";
import type { ChatPanelController } from "./chat-panel.svelte.ts";
import type { Composer } from "./composer.svelte.ts";
import LimitStrip from "./LimitStrip.svelte";
import QueueStrip from "./QueueStrip.svelte";
import Suggestions from "./Suggestions.svelte";
import type { Transcript } from "./transcript.ts";

// Where a prompt is written: the text with its attachments in it, the options
// it runs with, and send, which is stop while a turn runs.
let {
	composer,
	transcript,
	edited,
	artifacts,
	limits,
	onreview,
	onopen,
	onkeep,
	pickers,
	agentContext,
	branch,
	keys,
	keysFor,
	onmenu,
	onselect,
	onstop,
}: {
	composer: Composer;
	transcript: Transcript;
	edited: ChatPanelController["edited"];
	artifacts: ChatPanelController["artifacts"];
	limits: ChatPanelController["limits"];
	onreview: ChatPanelController["review"];
	onopen: ComponentProps<typeof ChatShelf>["onopen"];
	onkeep: ComponentProps<typeof ChatShelf>["onkeep"];
	pickers: ChatPanelController["pickers"];
	agentContext: ChatPanelController["agentContext"];
	branch: string;
	keys: ComponentProps<typeof ComposerBar>["keys"];
	keysFor: ComponentProps<typeof ComposerBar>["keysFor"];
	onmenu: ChatPanelController["menuChange"];
	onselect: ChatPanelController["selectOption"];
	onstop: () => void;
} = $props();

const activity = $derived(activityLabel(transcript));
const drafts = $derived(draftsLabel(transcript));
</script>

<form
	onsubmit={(event) => {
		event.preventDefault();
		composer.send();
	}}
>
	{#if composer.suggestions.length > 0}
		<div class="anchor">
			<Suggestions
				commands={composer.suggestions}
				selected={composer.selected}
				onaccept={composer.accept}
			/>
		</div>
	{/if}
	<div class="frame">
		<div class="column">
			{#if activity !== undefined}
				<ActivityLine label={activity} />
			{:else if drafts !== undefined}
				<ActivityLine label={drafts} waiting />
			{/if}
			<ChatShelf {artifacts} files={edited} {onopen} {onkeep} {onreview} />
			<QueueStrip
				queued={composer.queued}
				steering={transcript.steering && transcript.running}
				onsteer={composer.steer}
				onrecall={composer.recall}
				onremove={composer.unqueue}
			/>
			{#if limits.notice}
				<LimitStrip notice={limits.notice} onhide={limits.hide} />
			{/if}
			<div class="box">
				<div class="input">
					{#if composer.draft.text === ""}
						<span class="placeholder" aria-hidden="true">
							{promptPlaceholder(transcript)}
						</span>
					{/if}
					<div {@attach composer.input}></div>
				</div>
				<ComposerBar
					{composer}
					{transcript}
					{pickers}
					{agentContext}
					{branch}
					{keys}
					{keysFor}
					{onmenu}
					{onselect}
					{onstop}
				/>
			</div>
		</div>
	</div>
</form>

<style>
form {
	flex: none;
	padding-block: var(--spacing-2) var(--spacing-3);
}

/* In line with the transcript's column, which keeps room for its scrollbar on
   both sides. */
.frame {
	overflow: hidden;
	scrollbar-gutter: stable both-edges;
}

.column,
.anchor {
	max-width: var(--spacing-reading);
	margin-inline: auto;
}

.column {
	padding-inline: var(--spacing-4);
}

.anchor {
	position: relative;
}

.box {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-2);
	padding: var(--spacing-3) var(--spacing-1_5) var(--spacing-1_5);
	border: 1px solid
		color-mix(in srgb, var(--color-border-strong) 55%, var(--color-border));
	border-radius: var(--radius-composer);
	background: var(--color-raised);
	transition: border-color 120ms ease;
}

.box:hover {
	border-color: var(--color-border-strong);
}

.box:focus-within {
	border-color: var(--color-focus);
}

/* The editor draws the prompt; the placeholder lies under its first line. */
.input {
	position: relative;
}

.placeholder {
	position: absolute;
	inset-inline: var(--spacing-1_5);
	overflow: hidden;
	color: var(--color-text-muted);
	line-height: var(--leading-tight);
	text-overflow: ellipsis;
	white-space: nowrap;
	pointer-events: none;
}
</style>
