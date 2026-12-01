<script lang="ts">
import AlertTriangle from "@lucide/svelte/icons/alert-triangle";
import CircleCheck from "@lucide/svelte/icons/circle-check";
import CircleDashed from "@lucide/svelte/icons/circle-dashed";
import CircleX from "@lucide/svelte/icons/circle-x";
import Clock from "@lucide/svelte/icons/clock";
import Eye from "@lucide/svelte/icons/eye";
import LoaderCircle from "@lucide/svelte/icons/loader-circle";
import MessageCircle from "@lucide/svelte/icons/message-circle";
import {
	type Answer,
	checksHeadline,
	checksTone,
	mergeAnswer,
	reviewAnswer,
} from "@yaa/contracts/change-requests";
import type { ChangeRequest } from "@yaa/contracts/source-control";
import { Icon, RequestIcon } from "@yaa/ui";

// The request in one glance: its title, and three answers in words, one for
// the checks, one for the review and one for merging.
let { request }: { request: ChangeRequest } = $props();

const pills = {
	open: "Open",
	draft: "Draft",
	merged: "Merged",
	closed: "Closed",
} as const;

const checks = $derived.by((): Answer & { icon: typeof Eye } => {
	const tone = checksTone(request.checks);
	const text = checksHeadline(request.checks);
	if (tone === "failed") return { tone: "bad", text, icon: CircleX };
	if (tone === "running") return { tone: "wait", text, icon: LoaderCircle };
	if (tone === "passed") return { tone: "good", text, icon: CircleCheck };
	return { tone: "idle", text, icon: CircleDashed };
});
const review = $derived(reviewAnswer(request));
const merge = $derived(mergeAnswer(request));
const icons = {
	good: CircleCheck,
	bad: AlertTriangle,
	wait: Clock,
	idle: Eye,
	attention: MessageCircle,
} as const;
const answers = $derived(
	request.state === "merged" || request.state === "closed"
		? []
		: [
				{ key: "Checks", ...checks },
				{ key: "Review", ...review, icon: icons[review.tone] },
				{ key: "Merge", ...merge, icon: icons[merge.tone] },
			],
);
</script>

<header class="summary">
	<div class="title">
		<RequestIcon state={request.state} class="size-4" />
		<span class="name">{request.title}</span>
		<span class={["pill", request.state]}>{pills[request.state]}</span>
	</div>
	<div class="meta">
		<span class="mono">#{request.number}</span>
		<span aria-hidden="true">·</span>
		<span class="mono cut"
			>{request.sourceBranch} → {request.targetBranch}</span
		>
	</div>
</header>

{#if answers.length > 0}
	<dl class="answers">
		{#each answers as answer (answer.key)}
			<div class="answer">
				<dt>{answer.key}</dt>
				<dd>
					<Icon
						icon={answer.icon}
						class={[
							"size-4",
							answer.tone,
							answer.icon === LoaderCircle && "animate-spin",
						].join(" ")}
					/>
					<span class="words">
						<span class={answer.tone === "bad" ? "bad" : undefined}
							>{answer.text}</span
						>
						{#if answer.detail}
							<small>{answer.detail}</small>
						{/if}
					</span>
				</dd>
			</div>
		{/each}
	</dl>
{/if}

<style>
.summary {
	display: flex;
	flex: none;
	flex-direction: column;
	gap: var(--spacing-1);
	padding: var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
}
.title {
	display: flex;
	align-items: flex-start;
	gap: var(--spacing-2);
}
.title :global(svg) {
	margin-top: var(--spacing-0_5);
}
.name {
	display: -webkit-box;
	flex: 1;
	min-width: 0;
	overflow: hidden;
	color: var(--color-text);
	font-weight: var(--font-weight-medium);
	line-height: var(--leading-tight);
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 2;
	line-clamp: 2;
}
.pill {
	flex: none;
	padding: 0 var(--spacing-2);
	border-radius: 9px;
	background: var(--color-pressed);
	color: var(--color-text-soft);
	font-size: var(--text-3xs);
	font-weight: var(--font-weight-medium);
	line-height: 18px;
}
.pill.open {
	background: color-mix(in srgb, var(--color-tone-green) 14%, transparent);
	color: var(--color-tone-green);
}
.pill.merged {
	background: color-mix(in srgb, var(--color-tone-purple) 14%, transparent);
	color: var(--color-tone-purple);
}
.pill.closed {
	background: color-mix(in srgb, var(--color-tone-red) 14%, transparent);
	color: var(--color-tone-red);
}
.meta {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
	padding-left: calc(var(--spacing-4) + var(--spacing-2));
	overflow: hidden;
	color: var(--color-text-muted);
	font-size: var(--text-3xs);
	white-space: nowrap;
}
.mono {
	font-family: var(--font-mono);
}
.cut {
	overflow: hidden;
	text-overflow: ellipsis;
}
.answers {
	display: flex;
	flex: none;
	flex-direction: column;
	padding: var(--spacing-1_5) 0;
	border-bottom: 1px solid var(--color-border);
}
.answer {
	display: flex;
	align-items: flex-start;
	gap: var(--spacing-2);
	padding: var(--spacing-1_5) var(--spacing-3);
}
dt {
	flex: none;
	width: 3.5rem;
	color: var(--color-text-muted);
	font-size: var(--text-3xs);
	font-weight: var(--font-weight-medium);
	line-height: 18px;
	text-transform: uppercase;
}
dd {
	display: flex;
	flex: 1;
	align-items: flex-start;
	gap: var(--spacing-2);
	min-width: 0;
	line-height: 18px;
}
dd :global(svg) {
	flex: none;
	margin-top: 1px;
}
.words {
	display: flex;
	flex-direction: column;
}
small {
	color: var(--color-text-muted);
	font-size: var(--text-3xs);
	line-height: 16px;
}
.bad {
	color: var(--color-tone-red);
}
dd :global(.good) {
	color: var(--color-tone-green);
}
dd :global(.bad) {
	color: var(--color-tone-red);
}
dd :global(.wait) {
	color: var(--color-tone-blue);
}
dd :global(.idle) {
	color: var(--color-text-muted);
}
dd :global(.attention) {
	color: var(--color-state-attention);
}
</style>
