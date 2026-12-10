<script lang="ts">
import CircleCheck from "@lucide/svelte/icons/circle-check";
import Copy from "@lucide/svelte/icons/copy";
import ExternalLink from "@lucide/svelte/icons/external-link";
import { Icon, IconButton } from "@yaa/ui";
import type { NewIssueController } from "./new-issue.svelte.ts";

// The issue New issue just created: its key and title, a copy of its link
// and a way to open it.
let { form, copy }: { form: NewIssueController; copy: (text: string) => void } =
	$props();
</script>

{#if form.toast}
	{@const { issue } = form.toast}
	<div
		class="fixed bottom-footer left-1/2 mb-3 z-50 flex max-w-new-issue -translate-x-1/2 items-center gap-2 rounded-overlay border border-border-strong bg-overlay py-1.5 pr-1.5 pl-3 text-sm shadow-overlay"
		role="status"
	>
		<Icon icon={CircleCheck} class="size-4 text-state-done" />
		<span class="text-text-soft">Created</span>
		<span class="font-medium text-text">{issue.key}</span>
		<span class="min-w-0 truncate text-text-soft">{issue.title}</span>
		<IconButton icon={Copy} label="Copy link" onclick={() => copy(issue.url)} />
		<a
			class="inline-flex size-control items-center justify-center rounded-control text-text-muted hover:bg-hover hover:text-text"
			href={issue.url}
			target="_blank"
			rel="noreferrer"
			aria-label="Open"
			onclick={form.dismissToast}
			><Icon icon={ExternalLink} class="size-3.5" /></a
		>
	</div>
{/if}
