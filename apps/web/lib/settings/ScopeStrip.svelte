<script lang="ts">
import FileCog from "@lucide/svelte/icons/file-cog";
import Funnel from "@lucide/svelte/icons/funnel";
import { Icon } from "@yaa/ui";
import SettingsColumn from "./SettingsColumn.svelte";
import type { SettingsController } from "./settings.svelte.ts";

// Under the header: which file the screen's changes go to, and who they
// apply to; and the switch to list only what the scope sets.
let { settings }: { settings: SettingsController } = $props();

const place = $derived(settings.scopePlace);
const dir = $derived(settings.dir ?? "");
// A project's page holds the project's own choices, whatever the scope.
const projectPage = $derived(settings.page?.project !== undefined);
const saving = $derived(
	projectPage
		? {
				lead: `Settings for ${place.project?.name ?? "the project"}`,
				note: "stored on this computer, not in the repository",
				file: undefined,
			}
		: settings.scope === "worktree" && place.worktree !== undefined
			? {
					lead: `Settings for ${place.worktree.branch} only`,
					note: "stored on this computer, not in the repository, and removed with the worktree",
					file: `${dir}/worktrees/${place.worktree.id}.json`,
				}
			: settings.scope === "project" && place.project !== undefined
				? {
						lead: `Settings for ${place.project.name}`,
						note: "stored on this computer, not in the repository",
						file: `${dir}/projects/${place.project.id}.json`,
					}
				: {
						lead: "Settings for the whole app",
						note: "a project can set its own",
						file: `${dir}/settings.json`,
					},
);
</script>

<div class="h-footer shrink-0 border-b border-border text-xs text-text-muted">
	<SettingsColumn class="flex h-full items-center gap-2 px-3">
		<Icon icon={FileCog} class="size-3.5 shrink-0 text-text-soft" />
		<span class="min-w-0 truncate" title={saving.file}>
			<span class="font-medium text-text-soft">{saving.lead}</span>
			· {saving.note}
		</span>
		{#if !projectPage}
			<button
				type="button"
				class="ml-auto inline-flex h-row shrink-0 cursor-pointer items-center gap-1 rounded-chip border px-2 outline-focus focus-visible:outline-1 aria-pressed:border-focus aria-pressed:bg-accent-soft aria-pressed:text-text border-border-strong text-text-soft hover:bg-hover"
				aria-pressed={settings.onlySetHere}
				onclick={() => (settings.onlySetHere = !settings.onlySetHere)}
			>
				<Icon icon={Funnel} class="size-3" />
				Set here only
			</button>
		{/if}
	</SettingsColumn>
</div>
