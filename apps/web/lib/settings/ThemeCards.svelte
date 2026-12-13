<script lang="ts">
import Check from "@lucide/svelte/icons/check";
import { Icon } from "@yaa/ui";
import { navPrimary } from "@yaa/ui/focus";
import ThemePreviewArt from "./ThemePreviewArt.svelte";
import { missingTheme, themePreview } from "./theme-choices.ts";
import type { ThemesController } from "./themes.svelte.ts";

// A theme setting as a grid of the themes drawn in their colours, the
// chosen one marked; moving focus to one previews it
// (docs/design/ui.md, Settings screen).
let {
	themes,
	kind,
	value,
	label,
	disabled,
	onchange,
	onpreview,
}: {
	themes: ThemesController;
	// Lists only the themes of this kind.
	kind: "dark" | "light" | undefined;
	value: string;
	label: string;
	disabled: boolean;
	onchange: (value: string) => void;
	onpreview: (value: string | undefined) => void;
} = $props();
const missing = $derived(missingTheme(themes, value));
const listed = $derived(
	themes.choices.filter(
		(choice) =>
			kind === undefined || choice.theme.kind === kind || choice.id === value,
	),
);
</script>

{#if missing !== undefined}
	<p class="mb-2 text-sm text-state-attention">
		No theme “{missing}” any more, so the app shows yaa.
	</p>
{/if}

<div class="grid grid-cols-5 gap-2" role="radiogroup" aria-label={label}>
	{#each listed as choice (choice.id)}
		{@const chosen = choice.id === value}
		<button
			type="button"
			role="radio"
			aria-checked={chosen}
			{disabled}
			{@attach chosen ? navPrimary : undefined}
			class={[
				"flex min-w-0 cursor-pointer flex-col gap-1.5 rounded-control border p-1.5 text-left outline-focus focus-visible:outline-1 disabled:cursor-default disabled:opacity-60",
				chosen
					? "border-accent bg-accent-soft"
					: "border-transparent hover:bg-hover",
			]}
			onclick={() => onchange(choice.id)}
			onfocus={() => onpreview(choice.id)}
			onblur={() => onpreview(undefined)}
		>
			<ThemePreviewArt preview={themePreview(choice.theme)} />
			<span class="flex items-center gap-1 text-xs leading-none">
				<span class={["truncate", chosen ? "text-text" : "text-text-soft"]}
					>{choice.label}</span
				>
				{#if chosen}
					<Icon icon={Check} class="ml-auto size-3 text-accent" />
				{/if}
			</span>
			<span class="-mt-0.5 truncate text-2xs leading-none text-text-muted"
				>{choice.origin} · {choice.theme.kind}</span
			>
		</button>
	{/each}
</div>
