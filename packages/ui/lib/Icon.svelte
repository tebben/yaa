<script lang="ts">
import type { IconSource } from "./icon-source.ts";

// An SVG file becomes a mask over the text colour, so it follows hover and
// focus colours like a Lucide icon does. `spin` turns it while something is
// under way.
let {
	icon,
	spin = false,
	class: className,
}: {
	icon: IconSource;
	spin?: boolean;
	class?: string | undefined;
} = $props();
</script>

{#if typeof icon === "string"}
	<span
		class={["inline-block shrink-0 bg-current", spin && "yaa-spin", className]}
		style:mask={`url("${icon}") center / contain no-repeat`}
		aria-hidden="true"
	></span>
{:else}
	{@const Lucide = icon}
	<Lucide class={[spin && "yaa-spin", className]} aria-hidden="true" />
{/if}
