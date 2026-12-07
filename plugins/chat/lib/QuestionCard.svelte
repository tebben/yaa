<script lang="ts">
import type {
	QuestionAnswer,
	QuestionField,
} from "@yaa/contracts/agent-events";
import { Button, TextField } from "@yaa/ui";
import QuestionOptions from "./QuestionOptions.svelte";
import QuestionSteps from "./QuestionSteps.svelte";
import {
	answerWords,
	type FieldValues,
	furthestStep,
	hasAnswer,
	isFilled,
	stepText,
} from "./question.ts";
import { createQuestionFlow } from "./question-flow.svelte.ts";

// An agent question, one step at a time: the question, its options with a
// number key each, and Back and Next, or Answer on the last step. Once it is
// answered, what was answered. What is filled in and the step are the
// caller's to keep.
let {
	message,
	fields,
	answered,
	values,
	step,
	onset,
	onstep,
	onanswer,
}: {
	message: string;
	fields: readonly QuestionField[];
	answered: QuestionAnswer["action"] | undefined;
	values: FieldValues;
	step: number;
	onset: (name: string, value: FieldValues[string]) => void;
	onstep: (step: number) => void;
	onanswer: (answer: QuestionAnswer) => void;
} = $props();

const flow = createQuestionFlow(() => ({
	fields,
	answered,
	values,
	step,
	onset,
	onstep,
	onanswer,
}));
const { field } = $derived(flow);
const said = $derived(
	{ accept: "Answered", decline: "Declined", cancel: "Cancelled" }[
		answered ?? "accept"
	],
);
</script>

{#if answered === undefined && field !== undefined}
	<section
		class="waiting"
		aria-label="Question from the agent"
		{@attach flow.listen}
	>
		<header>
			<span
				>{fields.length > 1 ? `${fields.length} questions` : "Question"}</span
			>
			{#if fields.length > 1}
				<span class="count">{step + 1} of {fields.length}</span>
			{/if}
		</header>
		{#if fields.length > 1}
			<QuestionSteps
				titles={fields.map((_, index) => stepText(message, fields, index))}
				answered={fields.map((one) => isFilled(one, values))}
				reach={furthestStep(fields, values)}
				at={step}
				ongo={onstep}
			/>
		{/if}
		<!-- A new step starts with its first option focused. -->
		{#key step}
			<div class="step" {@attach flow.take}>
				<p class="question">{stepText(message, fields, step)}</p>
				{#if field.kind === "choice" || field.kind === "boolean"}
					<QuestionOptions
						options={flow.options}
						multiple={field.kind === "choice" && field.multiple}
						chosen={flow.chosen}
						other={field.kind === "choice" ? field.other : undefined}
						otherValue={String(
							(field.kind === "choice" && field.other
								? values[field.other.name]
								: undefined) ?? "",
						)}
						onpick={flow.pick}
						onother={(words) =>
							field.kind === "choice" &&
							field.other &&
							onset(field.other.name, words)}
					/>
				{:else}
					<TextField
						type={field.kind === "number" ? "number" : "text"}
						aria-label={field.title}
						value={String(values[field.name] ?? "")}
						oninput={(event) => onset(field.name, event.currentTarget.value)}
					/>
				{/if}
			</div>
		{/key}
		<footer>
			<button
				type="button"
				class="skip"
				onclick={() => onanswer({ action: "decline" })}
			>
				Skip all
			</button>
			<span class="grow"></span>
			{#if step > 0}
				<Button onclick={() => onstep(step - 1)}>Back</Button>
			{/if}
			<Button
				variant="primary"
				disabled={!hasAnswer(field, values)}
				onclick={() => flow.next()}
			>
				{flow.last ? "Answer" : "Next"}
			</Button>
		</footer>
	</section>
{:else}
	<p class="outcome">
		{said}{#if answered === "accept"}
			:
			{fields.flatMap((one) => answerWords(one, values)).join(", ")}
		{/if}
	</p>
{/if}

<style>
section {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-3);
	padding: var(--spacing-3);
	border: 1px solid var(--color-state-attention);
	border-radius: var(--radius-overlay);
	background: var(--color-menu);
}

header {
	display: flex;
	justify-content: space-between;
	color: var(--color-state-attention);
	font-size: var(--text-sm);
}

.count {
	color: var(--color-text-muted);
}

.step {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-3);
}

.question {
	font-size: var(--text-base);
	font-weight: var(--font-weight-medium);
	overflow-wrap: anywhere;
}

footer {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
}

.grow {
	flex: 1;
}

.skip {
	color: var(--color-text-muted);
	font-size: var(--text-sm);
	outline-color: var(--color-focus);
}

.skip:hover {
	color: var(--color-text);
}

.outcome {
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}
</style>
