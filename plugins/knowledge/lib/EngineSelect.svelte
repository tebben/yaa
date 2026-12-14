<script lang="ts">
import type { Space } from "@yaa/contracts/kb";
import { Select } from "@yaa/ui";
import { engineOptions } from "../format.ts";
import type { Knowledge } from "./knowledge.svelte.ts";

// What reads a space's scans, or summarises its documents: a model, the
// user's agent, the default or off.
let {
	knowledge,
	space,
	purpose,
}: { knowledge: Knowledge; space: Space; purpose: "ocr" | "text" } = $props();

const label = $derived(purpose === "ocr" ? "OCR model" : "Summary model");
</script>

<Select
	value={purpose === "ocr" ? space.settings.ocr : space.settings.summary}
	options={engineOptions(
		knowledge.models,
		purpose,
		space.privacy === "agents",
		knowledge.contributions.ocrEngines,
	)}
	{label}
	onchange={(choice) =>
		void knowledge.updateSpace(
			space.id,
			purpose === "ocr" ? { ocr: choice } : { summary: choice },
		)}
/>
