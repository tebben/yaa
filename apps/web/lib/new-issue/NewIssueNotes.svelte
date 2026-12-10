<script lang="ts">
import ExternalLink from "@lucide/svelte/icons/external-link";
import Search from "@lucide/svelte/icons/search";
import TriangleAlert from "@lucide/svelte/icons/triangle-alert";
import { Button, Icon } from "@yaa/ui";
import type { NewIssueController } from "./new-issue.svelte.ts";

// Above the foot: open issues like this one, what stops Create, and why the
// last try failed, with what would fix it.
let {
	form,
	signIn,
	copy,
}: {
	form: NewIssueController;
	signIn: () => void;
	copy: (text: string) => void;
} = $props();

const blocked = $derived(form.blockers);
const retry = $derived(
	form.failure?.retryAt === undefined
		? undefined
		: new Date(form.failure.retryAt).toLocaleTimeString([], {
				hour: "2-digit",
				minute: "2-digit",
			}),
);
</script>

<div class="flex flex-col gap-1.5 px-3 pb-2 empty:hidden">
	{#each form.similar as issue (issue.key)}
		<div
			class="flex h-control items-center gap-2 rounded-control bg-raised px-2 text-sm"
		>
			<Icon icon={Search} class="size-3.5 text-text-muted" />
			<span class="text-text-muted">Similar</span>
			<span class="text-text-soft">{issue.key}</span>
			<span class="min-w-0 flex-1 truncate text-text">{issue.title}</span>
			<a
				class="inline-flex items-center gap-1 px-1.5 text-text-soft hover:text-text"
				href={issue.url}
				target="_blank"
				rel="noreferrer"
				><Icon icon={ExternalLink} class="size-3.5" />Open</a
			>
			<Button variant="ghost" onclick={() => form.linkInBody(issue.key)}
				>Link in body</Button
			>
		</div>
	{/each}
	{#if blocked.unsupported.length > 0}
		<p class="flex items-center gap-2 text-sm text-text-soft">
			<Icon icon={TriangleAlert} class="size-3.5 text-state-attention" />
			{blocked.unsupported.join(", ")} cannot be set here; create the issue in
			the tracker.
			<Button onclick={() => copy(form.markdown)}>Copy issue</Button>
		</p>
	{:else if blocked.missing.length > 0}
		<p class="text-sm text-text-muted">
			Required: {blocked.missing.join(", ")}
		</p>
	{/if}
	{#if form.failure}
		<p class="flex items-center gap-2 text-sm text-state-error">
			<Icon icon={TriangleAlert} class="size-3.5" />
			<span class="min-w-0 flex-1">
				{form.failure.message}. Your issue is kept.
				{#if retry}
					Try again after {retry}.
				{/if}
			</span>
			{#if form.failure.signIn}
				<Button onclick={signIn}>Sign in</Button>
			{/if}
		</p>
	{/if}
</div>
