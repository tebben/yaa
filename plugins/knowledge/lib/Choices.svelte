<script lang="ts">
// One of a few choices, each a card with a dot, its title and a line on
// what it does, in a column or side by side.
let {
	label,
	options,
	value,
	onchange,
	row = false,
}: {
	label: string;
	options: readonly {
		value: string;
		title: string;
		text?: string | undefined;
	}[];
	value: string;
	onchange: (value: string) => void;
	row?: boolean;
} = $props();
</script>

<fieldset class={["choices", { row }]} aria-label={label}>
	{#each options as option (option.value)}
		<button
			type="button"
			aria-pressed={value === option.value}
			class={["choice", { chosen: value === option.value }]}
			onclick={() => onchange(option.value)}
		>
			<span class="dot" aria-hidden="true"></span>
			<span class="text">
				<span class="title">{option.title}</span>
				{#if option.text !== undefined}
					<span class="detail">{option.text}</span>
				{/if}
			</span>
		</button>
	{/each}
</fieldset>

<style>
.choices {
	display: flex;
	margin: 0;
	padding: 0;
	border: 0;
	flex-direction: column;
	gap: var(--spacing-2);
	min-width: 0;
}
.row {
	flex-direction: row;
}
.row .choice {
	flex: 1;
}
.choice {
	display: flex;
	align-items: flex-start;
	gap: var(--spacing-2_5);
	padding: var(--spacing-2_5) var(--spacing-3);
	border: 1px solid var(--color-border);
	border-radius: var(--radius-overlay);
	background: var(--color-menu);
	color: var(--color-text);
	font: inherit;
	text-align: left;
	cursor: pointer;
}
.choice:hover {
	background: var(--color-hover);
}
.choice.chosen {
	border-color: var(--color-focus);
	background: var(--color-accent-soft);
}
.dot {
	flex: none;
	width: var(--spacing-3_5);
	height: var(--spacing-3_5);
	margin-top: var(--spacing-0_5);
	border: 1px solid var(--color-border-strong);
	border-radius: 50%;
	background: var(--color-raised);
}
.chosen .dot {
	border: 4px solid var(--color-accent);
	background: var(--color-chrome);
}
.text {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-0_5);
	line-height: var(--leading-tight);
}
.title {
	font-size: var(--text-sm);
	font-weight: var(--font-weight-medium);
}
.detail {
	color: var(--color-text-soft);
	font-size: var(--text-xs);
}
</style>
