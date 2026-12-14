<script lang="ts">
import RotateCcw from "@lucide/svelte/icons/rotate-ccw";
import { scopeAllows } from "@yaa/contracts/settings";
import { IconButton } from "@yaa/ui";
import SettingControl from "./SettingControl.svelte";
import SettingTag from "./SettingTag.svelte";
import type { SettingsController } from "./settings.svelte.ts";
import type { ListedSetting } from "./settings-pages.ts";

// One setting at the screen's scope: its title and description, where its
// value comes from, a reset to the layer below while the scope sets it,
// and its control. A list, a text of several lines or the themes take the
// row's width under them.
let {
	settings,
	setting,
}: { settings: SettingsController; setting: ListedSetting } = $props();

const { key, spec } = $derived(setting);
const value = $derived(settings.scopeValues?.[key] ?? spec.default);
const locked = $derived(!scopeAllows(spec, settings.scope));
const origin = $derived(settings.originOf(key));
const own = $derived(origin === settings.scope);
const enabled = $derived(
	!locked &&
		setting.enabledBy.every((other) => settings.scopeValues?.[other] === true),
);
const wide = $derived(
	spec.type === "list" ||
		spec.type === "theme" ||
		(spec.type === "text" && spec.multiline === true),
);
</script>

<fieldset
	class={[
		"yaa-row flex min-w-0 gap-3 px-3 py-2",
		wide ? "flex-col" : "items-center",
		settings.selected === key && "yaa-row-selected",
	]}
	aria-label={spec.title}
	data-reveal={key}
	onfocusin={() => (settings.selected = key)}
	onpointerdown={() => (settings.selected = key)}
>
	<div class="flex min-w-0 flex-1 items-center gap-3">
		<div class="min-w-0 flex-1">
			<p
				class={!enabled
					? "text-text-muted"
					: own
						? "text-text"
						: "text-text-soft"}
			>
				{spec.title}
			</p>
			{#if spec.description}
				<p class="text-sm text-text-muted">{spec.description}</p>
			{/if}
		</div>
		<SettingTag {origin} {own} {locked} />
		<span class={["shrink-0", !own && "invisible"]}>
			<IconButton
				icon={RotateCcw}
				label={settings.scope === "app"
					? "Reset to default"
					: "Reset to the layer below"}
				onclick={() => settings.reset(key, spec.default)}
			/>
		</span>
	</div>
	<div class="shrink-0" data-nav-primary>
		<SettingControl
			agents={settings.agents}
			themes={settings.themes}
			{spec}
			{value}
			disabled={!enabled}
			onchange={(next) => settings.change(key, next)}
			onpreview={(next) => settings.preview(key, next)}
			onendpreview={() => settings.endPreview(key)}
			play={settings.playSound}
		/>
	</div>
</fieldset>
