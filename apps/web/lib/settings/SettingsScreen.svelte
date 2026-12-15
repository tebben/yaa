<script lang="ts">
import { revealIn } from "./reveal.ts";
import ScopeStrip from "./ScopeStrip.svelte";
import SettingDetails from "./SettingDetails.svelte";
import SettingsColumn from "./SettingsColumn.svelte";
import SettingsHead from "./SettingsHead.svelte";
import SettingsKeys from "./SettingsKeys.svelte";
import SettingsPageView from "./SettingsPageView.svelte";
import type { SettingsController } from "./settings.svelte.ts";

// The settings screen in the grid's place: a panel with the chosen page,
// or what the search found, at the scope its header picks, beside the
// selected setting's details (docs/design/ui.md, Settings screen).
let {
	settings,
	shortcut,
}: {
	settings: SettingsController;
	shortcut: (command: string) => readonly string[] | undefined;
} = $props();

const reveal = $derived.by(() => {
	const target = settings.revealing;
	return target === undefined
		? undefined
		: (root: HTMLElement) => revealIn(root, target, settings.revealed);
});
</script>

<div class="flex size-full gap-panel-gap">
	<section
		class="flex min-w-0 flex-1 flex-col overflow-hidden rounded-panel bg-surface"
		aria-label="Settings"
	>
		<SettingsHead {settings} />
		{#if settings.reach !== "app" || settings.page?.project !== undefined}
			<ScopeStrip {settings} />
		{/if}
		<div
			class="min-h-0 flex-1 overflow-y-auto pb-3 [scrollbar-gutter:stable]"
			{@attach reveal}
		>
			<SettingsColumn>
				{#each settings.shown as page (page.id)}
					<SettingsPageView
						{settings}
						{page}
						search={settings.query.trim() !== ""}
					/>
				{:else}
					<p class="px-3 pt-3 text-text-muted">
						{settings.onlySetHere
							? "This scope sets nothing here."
							: "No setting matches."}
					</p>
				{/each}
			</SettingsColumn>
		</div>
		<SettingsKeys
			{shortcut}
			reach={settings.reach}
			agents={settings.page?.view === "agents"}
		/>
	</section>
	{#if settings.reach !== "app"}
		<SettingDetails {settings} />
	{/if}
</div>
