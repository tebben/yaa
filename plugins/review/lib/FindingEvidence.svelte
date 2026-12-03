<script lang="ts">
import type { FindingEvidence } from "@yaa/contracts/annotations";

// Reproducible command and output attached to a finding or its fix.
let { evidence }: { evidence: FindingEvidence } = $props();
const label = $derived(
	evidence.passed === true
		? "Verified"
		: evidence.passed === false
			? "Reproduced"
			: "Evidence",
);
</script>

<div class="evidence">
	<div class="head">
		<span
			class={[
				"badge",
				{
					passed: evidence.passed === true,
					failed: evidence.passed === false,
				},
			]}
		>
			{label}
		</span>
		{#if evidence.command}
			<code class="command">{evidence.command}</code>
		{/if}
	</div>
	<pre class="output">{evidence.output}</pre>
</div>

<style>
.evidence {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1);
	padding: var(--spacing-1_5) var(--spacing-2);
	border: 1px solid var(--color-border);
	border-radius: var(--radius-control);
	background: var(--color-raised);
}

.head {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
	min-width: 0;
}

.badge {
	flex: none;
	font-size: var(--text-xs);
	color: var(--color-text-muted);
}

.badge.passed {
	color: var(--color-state-done);
}

.badge.failed {
	color: var(--color-state-error);
}

.command {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	color: var(--color-text-soft);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
}

.output {
	max-height: 12rem;
	overflow: auto;
	margin: 0;
	padding: 0;
	background: transparent;
	font-family: var(--font-mono);
	font-size: var(--text-xs);
	white-space: pre-wrap;
	word-break: break-word;
}
</style>
