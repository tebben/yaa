<script lang="ts">
import Check from "@lucide/svelte/icons/check";
import { Icon } from "@yaa/ui";

// The options of a choice, as rows with a number key each, the description
// of an option under it and a check on the ones taken. A choice that takes
// words too ends in a row to type them in.
type Option = {
	value: string;
	label: string;
	description?: string | undefined;
};
let {
	options,
	multiple,
	chosen,
	other,
	otherValue,
	onpick,
	onother,
}: {
	options: readonly Option[];
	multiple: boolean;
	chosen: readonly string[];
	// The row for answering in words, if the choice has one.
	other?: { description?: string | undefined } | undefined;
	otherValue: string;
	onpick: (value: string) => void;
	onother: (words: string) => void;
} = $props();
</script>

<fieldset class="options" aria-label={multiple ? "Choose any" : "Choose one"}>
	{#each options as option, index (option.value)}
		{@const taken = chosen.includes(option.value)}
		<button
			type="button"
			aria-pressed={taken}
			class={{ taken }}
			data-nav
			data-option
			data-value={option.value}
			onclick={() => onpick(option.value)}
		>
			<kbd>{index + 1}</kbd>
			<span class="text">
				<span class="label">{option.label}</span>
				{#if option.description}
					<span class="description">{option.description}</span>
				{/if}
			</span>
			{#if taken}
				<Icon icon={Check} />
			{/if}
		</button>
	{/each}
	{#if other}
		<label class="other">
			<kbd>{options.length + 1}</kbd>
			<input
				type="text"
				data-nav
				data-option
				data-other
				placeholder={other.description ?? "Something else"}
				spellcheck="false"
				value={otherValue}
				oninput={(event) => onother(event.currentTarget.value)}
			>
		</label>
	{/if}
</fieldset>

<style>
.options {
	min-width: 0;
	margin: 0;
	padding: 0;
	border: 0;
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1_5);
}

button,
.other {
	display: flex;
	align-items: center;
	gap: var(--spacing-3);
	padding: var(--spacing-2) var(--spacing-3);
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-overlay);
	text-align: left;
	outline-color: var(--color-focus);
}

button:hover,
button:focus-visible {
	background: var(--color-hover);
}

button.taken {
	border-color: var(--color-accent);
	background: var(--color-accent-soft);
}

.other {
	border-style: dashed;
}

.other:focus-within {
	border-color: var(--color-focus);
	border-style: solid;
}

kbd {
	display: grid;
	flex: none;
	place-items: center;
	width: var(--spacing-kbd);
	height: var(--spacing-kbd);
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-chip);
	background: var(--color-raised);
	color: var(--color-text-soft);
	font-family: var(--font-mono);
	font-size: var(--text-3xs);
}

.text {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-width: 0;
}

.description {
	color: var(--color-text-muted);
	font-size: var(--text-3xs);
}

button :global(svg) {
	flex: none;
	width: var(--spacing-3_5);
	height: var(--spacing-3_5);
	color: var(--color-accent);
}

input {
	flex: 1;
	min-width: 0;
	background: transparent;
	color: var(--color-text);
	outline: none;
}

input::placeholder {
	color: var(--color-text-muted);
}
</style>
