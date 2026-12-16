<script lang="ts">
import RefreshCw from "@lucide/svelte/icons/refresh-cw";
import TriangleAlert from "@lucide/svelte/icons/triangle-alert";
import { ContextRow, Icon, IconButton } from "@yaa/ui";
import { CONTEXT_KINDS, contextKey } from "./context-lists.svelte.ts";
import type { SettingsController } from "./settings.svelte.ts";

// The MCP and skills page: what the agents of the scope's worktree would
// load, switched at the screen's scope (docs/spec/09-mcp-skills.md).
let { settings }: { settings: SettingsController } = $props();

const context = $derived(settings.context);
const title = (kind: string) =>
	CONTEXT_KINDS.find((one) => one.kind === kind)?.title ?? kind;
const action =
	"inline-flex h-control items-center rounded-control px-1.5 text-sm text-text-muted outline-focus hover:bg-hover hover:text-text focus-visible:outline-1";
</script>

{#if context.failure}
	<p
		class="flex items-center gap-2 px-3 pt-3 text-sm text-state-error"
		role="alert"
	>
		<Icon icon={TriangleAlert} class="size-3.5" />
		{context.failure}
	</p>
{/if}
{#each context.problems as { provider, problem } (provider)}
	<p
		class="flex items-center gap-2 px-3 pt-3 text-sm text-state-attention"
		role="alert"
	>
		<Icon icon={TriangleAlert} class="size-3.5" />
		{provider}: {problem}
	</p>
{/each}
{#if context.lists === undefined}
	{#if !context.failure}
		<p class="px-3 pt-3 text-sm text-text-muted">Reading…</p>
	{/if}
{:else}
	{#each context.lists as list, index (list.kind)}
		{@const rows = settings.onlySetHere
			? list.rows.filter(({ setHere }) => setHere)
			: list.rows}
		<section aria-label={title(list.kind)}>
			<h2
				class="flex items-center gap-2 px-3 pt-3.5 pb-1.5 text-2xs font-semibold tracking-wider text-text-muted uppercase"
			>
				{title(list.kind)}
				<span class="text-xs font-normal tracking-normal normal-case">
					{list.on} of {list.rows.length} on{list.tokens === undefined
						? ""
						: ` · ~${list.tokens.toLocaleString("en-US")} tokens`}
				</span>
				<span class="ml-auto flex font-normal tracking-normal normal-case">
					<button
						type="button"
						class={action}
						onclick={() => context.set(list.kind, undefined, true)}
					>
						Turn all on
					</button>
					<button
						type="button"
						class={action}
						onclick={() => context.set(list.kind, undefined, false)}
					>
						Turn all off
					</button>
					{#if index === 0}
						<IconButton
							icon={RefreshCw}
							label="Read again"
							onclick={context.refresh}
						/>
					{/if}
				</span>
			</h2>
			<div class="flex flex-col divide-y divide-border">
				{#each rows as row (row.name)}
					{@const key = contextKey(list.kind, row.name)}
					<ContextRow
						{row}
						reveal={key}
						selected={settings.selected === key}
						onselect={() => (settings.selected = key)}
						onset={(enabled) => context.set(list.kind, row.name, enabled)}
					/>
				{:else}
					<p class="px-3 py-1.5 text-sm text-text-muted">
						{settings.onlySetHere ? "This scope sets none." : "None found."}
					</p>
				{/each}
			</div>
		</section>
	{/each}
{/if}
