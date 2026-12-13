<script lang="ts">
import FileCog from "@lucide/svelte/icons/file-cog";
import Funnel from "@lucide/svelte/icons/funnel";
import { Icon } from "@yaa/ui";
import type { SettingsController } from "./settings.svelte.ts";

// Under the header: which file the screen's changes go to, and who they
// apply to; and the switch to list only what the scope sets.
let { settings }: { settings: SettingsController } = $props();

const place = $derived(settings.scopePlace);
const dir = $derived(settings.dir ?? "");
const saving = $derived(
	settings.scope === "worktree" && place.worktree !== undefined
		? {
				file: `${dir}/worktrees/${place.worktree.id}.json`,
				note: `for ${place.worktree.branch} only, on this computer, and gone with the worktree`,
			}
		: settings.scope === "project" && place.project !== undefined
			? {
					file: `${dir}/projects/${place.project.id}.json`,
					note: `for ${place.project.name} and its worktrees, on this computer only`,
				}
			: {
					file: `${dir}/settings.json`,
					note: "for every project and worktree that sets none of its own",
				},
);
</script>

<div
	class="flex h-footer shrink-0 items-center gap-2 border-b border-border px-3 text-xs text-text-muted"
>
	<Icon icon={FileCog} class="size-3.5 shrink-0 text-text-soft" />
	<span class="min-w-0 truncate">
		Saving to <span class="font-mono text-text-soft">{saving.file}</span>
		· {saving.note}
	</span>
	<button
		type="button"
		class="ml-auto inline-flex h-row shrink-0 cursor-pointer items-center gap-1 rounded-chip border px-2 outline-focus focus-visible:outline-1 aria-pressed:border-focus aria-pressed:bg-accent-soft aria-pressed:text-text border-border-strong text-text-soft hover:bg-hover"
		aria-pressed={settings.onlySetHere}
		onclick={() => (settings.onlySetHere = !settings.onlySetHere)}
	>
		<Icon icon={Funnel} class="size-3" />
		Set here only
	</button>
</div>
