<script lang="ts">
import Check from "@lucide/svelte/icons/check";
import Copy from "@lucide/svelte/icons/copy";
import ExternalLink from "@lucide/svelte/icons/external-link";
import SquareTerminal from "@lucide/svelte/icons/square-terminal";
import { Button, Icon, IconButton } from "@yaa/ui";
import { type DoctorRowView, messageParts } from "./doctor-groups.ts";

// One thing the check looked at: a glyph and word for its state, so colour
// is never the only sign, what was found, and the step that fixes it. An
// optional one is a single quiet line.
let {
	row,
	copied,
	canSignIn,
	oncopy,
	onsignin,
}: {
	row: DoctorRowView;
	copied: boolean;
	canSignIn: boolean;
	oncopy: () => void;
	onsignin: () => void;
} = $props();

const item = $derived(row.item);
const detail = $derived(
	[item.version, item.account].filter((part) => part !== undefined).join(" · "),
);
const signs = $derived(
	item.state === "signed-out" && item.command !== undefined && canSignIn,
);
const explains = $derived(
	!row.optional && (item.state !== "ok" || item.id === "git.identity"),
);
</script>

{#snippet install(url: string)}
	<a
		class="inline-flex h-control items-center gap-1.5 rounded-control border border-border-strong/80 bg-raised px-2.5 text-sm text-text outline-focus hover:border-border-strong hover:bg-selection focus-visible:outline-1"
		href={url}
		target="_blank"
		rel="noreferrer"
		title={url}
	>
		How to install
		<Icon icon={ExternalLink} class="size-3.5 text-text-muted" />
	</a>
{/snippet}

<li class="flex gap-2 px-3 py-2.5">
	<Icon icon={row.icon} class={`mt-0.5 size-4 shrink-0 ${row.tone}`} />
	<div class="flex min-w-0 flex-1 flex-col gap-1.5">
		<div class="flex items-center gap-2">
			<span
				class={["font-medium", row.optional ? "text-text-soft" : "text-text"]}
				>{item.title}</span
			>
			{#if detail}
				<span
					class="min-w-0 truncate font-mono text-xs text-text-muted select-text"
					>{detail}</span
				>
			{/if}
			<span class={["ml-auto shrink-0 text-sm", row.tone]}>{row.label}</span>
			{#if row.optional && item.url}
				{@render install(item.url)}
			{/if}
		</div>
		{#if explains}
			<p class="text-sm text-text-soft select-text">
				{#each messageParts(item.message) as part, index (index)}
					{#if part.code}
						<code class="font-mono text-xs text-text">{part.text}</code>
					{:else}
						{part.text}
					{/if}
				{/each}
			</p>
		{/if}
		{#if !row.optional && item.state !== "ok" && (item.command || item.url)}
			<div class="flex items-start gap-2">
				{#if item.command}
					<code
						class="min-h-control min-w-0 flex-1 rounded-control border border-border-strong bg-chrome px-2 py-1 font-mono text-xs break-all whitespace-pre-wrap text-text select-text"
						>{item.command}</code
					>
					<IconButton
						icon={copied ? Check : Copy}
						label={copied ? "Copied" : "Copy command"}
						onclick={oncopy}
					/>
					{#if signs}
						<Button
							onclick={onsignin}
							title="Runs the command in a new terminal of the open worktree"
							><Icon icon={SquareTerminal} class="size-3.5" />Sign in in a
							terminal</Button
						>
					{/if}
				{/if}
				{#if item.url}
					{@render install(item.url)}
				{/if}
			</div>
		{/if}
	</div>
</li>
