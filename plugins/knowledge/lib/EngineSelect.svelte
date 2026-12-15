<script lang="ts">
import type { Space } from "@yaa/contracts/kb";
import { Select } from "@yaa/ui";
import { onMount } from "svelte";
import { engineOptions } from "../format.ts";
import type { Knowledge } from "./knowledge.svelte.ts";

// What reads a space's scans, or summarises its documents: a downloaded
// model, an agent's or a model server's model, the default or off.
let {
	knowledge,
	space,
	purpose,
}: { knowledge: Knowledge; space: Space; purpose: "ocr" | "text" } = $props();

onMount(() => knowledge.checkModelChoices());

const label = $derived(purpose === "ocr" ? "OCR model" : "Summary model");
const value = $derived(
	purpose === "ocr" ? space.settings.ocr : space.settings.summary,
);
</script>

<Select
	{value}
	options={engineOptions(
		knowledge.models,
		purpose,
		space.privacy === "agents",
		knowledge.contributions.ocrEngines,
		knowledge.modelChoices,
		knowledge.engineDefaults[purpose],
		value,
	)}
	{label}
	onchange={(choice) =>
		void knowledge.updateSpace(
			space.id,
			purpose === "ocr" ? { ocr: choice } : { summary: choice },
		)}
/>
