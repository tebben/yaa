<script lang="ts">
import FindingRow from "./FindingRow.svelte";
import type { ReviewPanelController } from "./review-panel.svelte.ts";

// The changed files in the order to read them, riskiest first when the
// agent set one, each with what was found in it by line.
let { panel }: { panel: ReviewPanelController } = $props();
const RISK = { high: "High risk", medium: "Medium risk", low: "Low risk" };
</script>

<ol>
	{#each panel.files as file, index (file.key)}
		<li class="file">
			{#if file.path === undefined}
				<p class="head whole">The whole change</p>
			{:else}
				{@const path = file.path}
				{@const name = path.slice(path.lastIndexOf("/") + 1)}
				<button
					type="button"
					class="head"
					title={path}
					onclick={() => panel.openBranchFile(path)}
				>
					<span class="position">{index + (panel.files[0]?.path ? 1 : 0)}</span>
					<span class="text">
						<span class="line">
							<span class="path">{name}</span>
							<span class="folder">{path.slice(0, -name.length - 1)}</span>
							{#if file.entry}
								<span class={["risk", file.entry.risk]}>
									{RISK[file.entry.risk]}
								</span>
							{/if}
						</span>
						{#if file.entry}
							<span class="summary">{file.entry.summary}</span>
						{/if}
					</span>
				</button>
			{/if}
			{#if file.items.length > 0}
				<ul>
					{#each file.items as annotation (annotation.id)}
						<li><FindingRow {panel} {annotation} file /></li>
					{/each}
				</ul>
			{/if}
		</li>
	{/each}
</ol>

<style>
ol {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-2);
}

.head {
	display: flex;
	align-items: baseline;
	gap: var(--spacing-2);
	width: 100%;
	padding: var(--spacing-1) var(--spacing-2);
	border-radius: var(--radius-control);
	text-align: left;
	outline-color: var(--color-focus);
}

button.head:hover,
button.head:focus-visible {
	background: var(--color-hover);
}

button.head:focus-visible {
	outline-style: solid;
	outline-width: 1px;
}

.position {
	flex: none;
	min-width: var(--spacing-4);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	font-variant-numeric: tabular-nums;
	text-align: right;
}

.whole {
	color: var(--color-text);
	font-size: var(--text-xs);
}

.text {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: var(--spacing-0_5);
	min-width: 0;
}

.line {
	display: flex;
	align-items: baseline;
	gap: var(--spacing-2);
	min-width: 0;
}

.path {
	flex: none;
	max-width: 100%;
	overflow: hidden;
	color: var(--color-text);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
	text-overflow: ellipsis;
	white-space: nowrap;
}

.folder {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	color: var(--color-text-muted);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
	text-overflow: ellipsis;
	white-space: nowrap;
}

.risk {
	flex: none;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}

.risk.high {
	color: var(--color-state-error);
}

.risk.medium {
	color: var(--color-state-attention);
}

.summary {
	color: var(--color-text-soft);
	font-size: var(--text-xs);
	line-height: var(--leading-tight);
}

ul {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-0_5);
	margin-top: var(--spacing-0_5);
	padding-left: var(--spacing-4);
}
</style>
