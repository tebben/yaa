<script lang="ts">
import Link from "@lucide/svelte/icons/link";
import X from "@lucide/svelte/icons/x";
import { Icon, IconButton } from "@yaa/ui";
import { quoteShown } from "./issue-form.ts";
import type { NewIssueController } from "./new-issue.svelte.ts";

// The quote under the typed text, as the issue will have it, and whether its
// code has a permalink.
let { form }: { form: NewIssueController } = $props();
const shown = $derived(quoteShown(form.quote));
</script>

{#if form.quote !== ""}
	<div class="flex flex-col gap-1.5 px-3 pb-3">
		<div
			class="flex items-start rounded-control border border-border bg-raised"
		>
			<pre
				class="min-w-0 flex-1 overflow-x-auto px-3 py-2 font-mono text-sm text-text-soft"
			>{shown}</pre>
			<IconButton
				icon={X}
				label="Remove the quote"
				onclick={form.removeQuote}
			/>
		</div>
		{#if form.quoteLink !== undefined}
			{@const link = form.quoteLink}
			<p class="flex items-center gap-1.5 text-sm text-text-muted">
				<Icon icon={Link} class="size-3.5" />
				{#if link.kind === "found"}
					<span>
						Permalink to
						<span class="font-mono">{link.commit.slice(0, 7)}</span>, on
						{link.remote}
					</span>
				{:else if link.kind === "none"}
					Not pushed, so quoted without a link
				{:else}
					Looking for a permalink…
				{/if}
			</p>
		{/if}
	</div>
{/if}
