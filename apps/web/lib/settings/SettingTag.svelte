<script lang="ts">
import type { SettingOrigin } from "@yaa/contracts/settings";

// Where a setting's value comes from, when not its default: the app's
// settings.json, the project's or the worktree's file, in the accent
// colour when it is the screen's own scope; or that only the app sets it.
let {
	origin,
	own,
	locked,
}: { origin: SettingOrigin; own: boolean; locked: boolean } = $props();
const text = $derived(locked ? "app only" : origin === "default" ? "" : origin);
</script>

{#if text !== ""}
	<span
		class={[
			"inline-flex h-kbd shrink-0 items-center rounded-chip px-1.5 font-mono text-2xs",
			own && !locked
				? "bg-accent-soft text-accent"
				: "border border-border-strong text-text-muted",
		]}
	>
		{text}
	</span>
{/if}
