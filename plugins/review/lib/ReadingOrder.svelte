<script lang="ts">
import ChevronDown from "@lucide/svelte/icons/chevron-down";
import ChevronRight from "@lucide/svelte/icons/chevron-right";
import { Icon } from "@yaa/ui";
import type { ReviewPanelController } from "./review-panel.svelte.ts";

// Agent-suggested file review order, riskiest first, with one line per file.
let { panel }: { panel: ReviewPanelController } = $props();
const files = $derived(panel.review?.readingOrder ?? []);
let expanded = $state(false);
const RISK_LABEL = { high: "High", medium: "Med", low: "Low" } as const;
</script>

{#if files.length > 0}
	<section class="order" aria-label="Reading order">
		<button
			type="button"
			class="toggle"
			aria-expanded={expanded}
			onclick={() => (expanded = !expanded)}
		>
			<Icon
				icon={expanded ? ChevronDown : ChevronRight}
				class="size-3.5 shrink-0"
			/>
			<span>Reading order</span>
			<span class="count">{files.length}</span>
		</button>
		{#if expanded}
			<ol>
				{#each files as file, index (file.path)}
					<li>
						<button
							type="button"
							class="row"
							onclick={() => panel.openBranchFile(file.path)}
						>
							<span class="num">{index + 1}.</span>
							<span class={["risk", file.risk]}>{RISK_LABEL[file.risk]}</span>
							<span class="details">
								<span class="path" title={file.path}>{file.path}</span>
								<span class="summary">{file.summary}</span>
							</span>
						</button>
					</li>
				{/each}
			</ol>
		{/if}
	</section>
{/if}

<style>
.order {
	border-bottom: 1px solid var(--color-border);
}

.toggle {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
	width: 100%;
	padding: var(--spacing-1_5) var(--spacing-3);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	text-align: left;
}

.toggle:hover {
	color: var(--color-text);
}

.count {
	margin-left: auto;
	color: var(--color-text-muted);
}

ol {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-0_5);
	padding: 0 var(--spacing-2) var(--spacing-2);
}

.row {
	display: flex;
	align-items: flex-start;
	gap: var(--spacing-1_5);
	width: 100%;
	padding: var(--spacing-1) var(--spacing-1_5);
	border-radius: var(--radius-control);
	text-align: left;
}

.row:hover {
	background: var(--color-raised);
}

.num {
	flex: none;
	color: var(--color-text-muted);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
}

.risk {
	flex: none;
	font-size: var(--text-xs);
	color: var(--color-text-muted);
}

.risk.high {
	color: var(--color-state-error);
}

.risk.medium {
	color: var(--color-state-attention);
}

.details {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-width: 0;
}

.path {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	color: var(--color-text);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
}

.summary {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
</style>
