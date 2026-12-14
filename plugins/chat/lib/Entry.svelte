<script lang="ts">
import Activity from "./Activity.svelte";
import ArtifactCard from "./ArtifactCard.svelte";
import type { Block } from "./activity.ts";
import { stoppedText } from "./chat-summary.ts";
import IssueDraftCard from "./IssueDraftCard.svelte";
import Markdown from "./Markdown.svelte";
import Permission from "./Permission.svelte";
import Prompt from "./Prompt.svelte";
import QuestionCard from "./QuestionCard.svelte";
import RecallCard from "./RecallCard.svelte";
import ResponseStats from "./ResponseStats.svelte";
import ReviewPrompt from "./ReviewPrompt.svelte";
import ToolRow from "./ToolRow.svelte";
import type { TranscriptView } from "./transcript-view.svelte.ts";

// One block of the transcript. `streaming` while the agent still writes it.
let {
	block,
	view,
	streaming,
}: { block: Block; view: TranscriptView; streaming: boolean } = $props();
</script>

{#if block.kind === "activity"}
	<Activity {block} active={streaming} {view} />
{:else}
	{@const item = block.item}
	{#if item.kind === "prompt" && item.review}
		<ReviewPrompt
			itemKey={item.key}
			text={item.text}
			review={item.review}
			{view}
		/>
	{:else if item.kind === "prompt"}
		<Prompt
			itemKey={item.key}
			text={item.text}
			attachments={item.attachments}
			steered={item.steered}
			{view}
		/>
	{:else if item.kind === "message"}
		<div class="response">
			<Markdown text={item.text} {view} {streaming} />
			{#if item.stats && !streaming}
				<ResponseStats stats={item.stats} key={item.key} {view} />
			{/if}
		</div>
	{:else if item.kind === "tool"}
		<ToolRow {item} {view} />
	{:else if item.kind === "permission"}
		<Permission
			title={item.title}
			options={item.options}
			answer={item.answer}
			onanswer={(option) => view.answerPermission(item.requestId, option)}
		/>
	{:else if item.kind === "question"}
		<QuestionCard
			message={item.message}
			fields={item.fields}
			answered={item.answer}
			values={view.values(item.key)}
			step={view.stepOf(item.key)}
			onstep={(step) => view.setStep(item.key, step)}
			onset={(name, value) => view.setValue(item.key, name, value)}
			onanswer={(answer) => view.answerQuestion(item.requestId, answer)}
		/>
	{:else if item.kind === "artifact"}
		<ArtifactCard
			artifact={item.artifact}
			onopen={() => view.openArtifact(item.artifact)}
		/>
	{:else if item.kind === "recall"}
		<RecallCard recall={item.recall} {view} />
	{:else if item.kind === "issueDraft"}
		<IssueDraftCard {item} {view} />
	{:else if item.kind === "stopped"}
		<p class="note">{stoppedText(item.reason)}</p>
	{:else if item.kind === "resumed"}
		<p class="note">Agent started again</p>
	{:else if item.kind === "error"}
		<p class="error">{item.message}</p>
	{/if}
{/if}

<style>
.note {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}

.error {
	color: var(--color-state-error);
	white-space: pre-wrap;
}
</style>
