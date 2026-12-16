<script lang="ts">
import ChevronRight from "@lucide/svelte/icons/chevron-right";
import Filter from "@lucide/svelte/icons/list-filter";
import RefreshCw from "@lucide/svelte/icons/refresh-cw";
import TriangleAlert from "@lucide/svelte/icons/triangle-alert";
import { keyParts } from "@yaa/commands/key-chord";
import { Button, ContextRow, Icon, IconButton, Kbd, TextField } from "@yaa/ui";
import type { ChatContext } from "./chat-context.svelte.ts";

// The chat's MCP servers and skills, switched for its worktree, with what a
// restart would change and the keys that work in it
// (docs/spec/09-mcp-skills.md).
let {
	context,
	branch,
	keysFor,
}: {
	context: ChatContext;
	branch: string;
	keysFor: (command: string) => readonly string[];
} = $props();

const HINTS = [
	{ command: "chat.contextFilter", label: "filter" },
	{ command: "chat.contextReset", label: "reset to project" },
	{ command: "chat.contextAllOn", label: "all on" },
	{ command: "chat.contextAllOff", label: "all off" },
	{ command: "chat.contextRestart", label: "restart agent" },
	{ command: "chat.contextClose", label: "close" },
] as const;

// Space is the switch's own key.
const hints = $derived([
	{ keys: ["Space"], label: "switch" },
	...HINTS.flatMap(({ command, label }) => {
		const [key] = keysFor(command);
		return key === undefined ? [] : [{ keys: keyParts(key), label }];
	}),
]);
</script>

<header class="flex items-center gap-2 border-b border-border px-3 py-2">
	<p class="min-w-0 flex-1 truncate text-sm text-text">
		Worktree <span class="font-mono text-text-soft">{branch}</span>
	</p>
	<IconButton icon={RefreshCw} label="Read again" onclick={context.refresh} />
	<div class="w-40">
		<TextField
			icon={Filter}
			placeholder="Filter"
			aria-label="Filter"
			bind:value={context.filter}
			{@attach context.filterField}
		/>
	</div>
</header>
<div class="min-h-0 flex-1 overflow-y-auto py-1">
	{#each context.problems as problem (problem)}
		<p class="px-3 py-1 text-xs text-state-attention">{problem}</p>
	{/each}
	{#if context.lists === undefined}
		<p class="px-3 py-2 text-xs text-text-muted">Reading…</p>
	{:else}
		{#each context.lists as list (list.kind)}
			<section aria-label={list.title}>
				<h3
					class="px-3 pt-2 pb-1 font-mono text-2xs tracking-wide text-text-muted uppercase"
				>
					{list.title}
					<span class="normal-case">
						{list.on} of {list.rows.length} on{list.tokens === undefined
							? ""
							: ` · ~${list.tokens} tokens`}
					</span>
				</h3>
				{#if list.warning !== undefined}
					<p
						class="flex items-center gap-1.5 px-3 pb-1 text-xs text-state-attention"
					>
						<Icon icon={TriangleAlert} class="size-3.5 shrink-0" />
						{list.warning}
					</p>
				{/if}
				{#each list.rows as row (row.name)}
					<ContextRow
						{row}
						selected={context.isFocused(list.kind, row.name)}
						kept={context.keptBy(row)}
						onset={(enabled) => context.set(list.kind, row.name, enabled)}
						onselect={() => context.focus(list.kind, row.name)}
					/>
				{:else}
					<p class="px-3 py-1 text-xs text-text-muted">None found.</p>
				{/each}
			</section>
		{/each}
	{/if}
</div>
<footer class="flex flex-col gap-2 border-t border-border px-3 py-2">
	<div class="flex items-center gap-2">
		{#if context.changes > 0}
			<span class="text-xs text-state-attention">
				{context.changes}
				{context.changes === 1 ? "change" : "changes"} · restart to apply
			</span>
		{/if}
		<Button
			size="small"
			variant={context.changes > 0 ? "primary" : "default"}
			disabled={!context.canRestart}
			title={context.canRestart ? undefined : "Waits for the turn to end"}
			onclick={context.restart}
		>
			Restart agent
		</Button>
		<span class="flex-1"></span>
		<Button size="small" variant="ghost" onclick={context.openDefaults}>
			Project defaults
			<Icon icon={ChevronRight} class="size-3.5" />
		</Button>
	</div>
	{#if hints.length > 0}
		<p
			class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-muted"
		>
			{#each hints as hint (hint.label)}
				<span class="inline-flex items-center gap-1">
					<Kbd keys={hint.keys} />
					{hint.label}
				</span>
			{/each}
		</p>
	{/if}
</footer>
