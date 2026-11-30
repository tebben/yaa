<script lang="ts">
// What the graph's nodes stand for.
</script>

<ul>
	<li>
		<svg viewBox="0 0 12 12" aria-hidden="true">
			<circle class="filled" cx="6" cy="6" r="4" />
		</svg>
		pushed
	</li>
	<li>
		<svg viewBox="0 0 12 12" aria-hidden="true">
			<circle cx="6" cy="6" r="4" />
		</svg>
		↑ not pushed
	</li>
	<li>
		<svg viewBox="0 0 12 12" aria-hidden="true">
			<circle class="dashed" cx="6" cy="6" r="4" />
		</svg>
		↓ not pulled
	</li>
	<li>
		<svg viewBox="0 0 12 12" aria-hidden="true">
			<circle cx="6" cy="6" r="5" />
			<circle cx="6" cy="6" r="1.5" />
		</svg>
		checked out
	</li>
</ul>

<style>
ul {
	display: flex;
	flex: none;
	gap: var(--spacing-3_5);
	height: var(--spacing-control);
	padding: 0 var(--spacing-3);
	overflow: hidden;
	border-top: 1px solid var(--color-border);
	color: var(--color-text-muted);
	font-size: var(--text-3xs);
	white-space: nowrap;
}

li {
	display: flex;
	align-items: center;
	gap: var(--spacing-1);
}

svg {
	width: var(--spacing-3);
	height: var(--spacing-3);
	fill: none;
	stroke: currentColor;
	stroke-width: 1.5;
}

.filled {
	fill: currentColor;
}

.dashed {
	stroke-dasharray: 2.5 2;
}

/* No room for it beside a narrow graph: the arrows and the hover card say
   the same. */
@container graph (max-width: 420px) {
	ul {
		display: none;
	}
}
</style>
