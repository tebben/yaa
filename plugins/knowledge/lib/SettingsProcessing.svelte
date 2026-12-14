<script lang="ts">
import type { Space } from "@yaa/contracts/kb";
import { Button, Select, Switch } from "@yaa/ui";
import { EXPIRY_OPTIONS, expiryDays, expiryValue } from "../format.ts";
import EngineSelect from "./EngineSelect.svelte";
import HomeGroup from "./HomeGroup.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import SettingRow from "./SettingRow.svelte";

// What processes a space's documents, and how long it keeps its uploads.
let { knowledge, space }: { knowledge: Knowledge; space: Space } = $props();
</script>

<HomeGroup title="Processing">
	<SettingRow title="OCR model">
		{#snippet end()}
			<EngineSelect {knowledge} {space} purpose="ocr" />
		{/snippet}
	</SettingRow>
	<SettingRow title="Summary model">
		{#snippet end()}
			<EngineSelect {knowledge} {space} purpose="text" />
		{/snippet}
	</SettingRow>
	<SettingRow title="Suggest new tags">
		{#snippet end()}
			<Switch
				checked={space.settings.suggestTags}
				label="Suggest new tags"
				onchange={(on) =>
					void knowledge.updateSpace(space.id, { suggestTags: on })}
			/>
		{/snippet}
	</SettingRow>
	<SettingRow title="Model tags" note="Remove the model's tags and tag again">
		{#snippet end()}
			<Button size="small" onclick={() => void knowledge.resetTags(space.id)}
				>Re-tag</Button
			>
		{/snippet}
	</SettingRow>
	<SettingRow title="Delete uploads after">
		{#snippet end()}
			<Select
				value={expiryValue(space.settings.expiryDays)}
				options={EXPIRY_OPTIONS}
				label="Delete uploads after"
				onchange={(value) =>
					void knowledge.updateSpace(space.id, {
						expiryDays: expiryDays(value),
					})}
			/>
		{/snippet}
	</SettingRow>
</HomeGroup>
