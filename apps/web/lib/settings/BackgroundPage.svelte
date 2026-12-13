<script lang="ts">
import { Button } from "@yaa/ui";
import { onMount } from "svelte";
import { type BackgroundController, mcpConfig } from "./background.svelte.ts";

// The core as it runs now, whether it runs on as the settings above say,
// and the yaa-kb command: install it, and what an MCP client's
// configuration needs to start its server.
let {
	background,
	keepsRunning,
}: { background: BackgroundController; keepsRunning: boolean } = $props();
const state = $derived(background.state);

onMount(() => void background.load());
</script>

<section class="flex flex-col gap-2">
	<h2 class="px-3 font-medium text-text">The core</h2>
	<div class="rounded-panel bg-menu p-3 text-text-soft">
		{#if state === undefined}
			<p>Reading…</p>
		{:else}
			<p>
				Runs as process {state.pid}.
				{keepsRunning
					? "It keeps running when you close yaa, until you quit yaa from the palette."
					: "It stops when you close yaa, unless yaa-kb is using it."}
			</p>
		{/if}
	</div>
</section>
<section class="flex flex-col gap-2">
	<h2 class="px-3 font-medium text-text">yaa-kb</h2>
	<div class="flex flex-col gap-3 rounded-panel bg-menu p-3">
		<p class="text-text-soft">
			Search and fill the knowledge base from a terminal, and give it to MCP
			clients outside yaa with <span class="font-mono">yaa-kb mcp</span>. It
			starts the core when it does not run. MCP clients read only the spaces you
			let yaa-kb read on their pages in the Knowledge section.
		</p>
		{#if state !== undefined}
			<div class="flex items-center gap-3">
				<p class="flex-1 text-sm text-text-soft">
					{#if state.kbCommand.installed}
						Installed at
						<span class="font-mono select-text">{state.kbCommand.path}</span>.
						{#if !state.kbCommand.onPath}
							That folder is not on your PATH: add it, or run the command by its
							path.
						{/if}
					{:else}
						Not installed. Installing writes
						<span class="font-mono">{state.kbCommand.path}</span>.
					{/if}
				</p>
				<Button
					disabled={background.busy}
					onclick={() => void background.installKbCommand()}
				>
					{state.kbCommand.installed ? "Install again" : "Install"}
				</Button>
			</div>
			{#if state.kbCommand.installed}
				<div class="flex items-start gap-3">
					<pre
						class="flex-1 overflow-x-auto rounded-panel bg-surface p-2 font-mono text-sm text-text select-text"
					>{mcpConfig(state.kbCommand.path)}</pre>
					<Button
						onclick={() =>
							void background.copy(mcpConfig(state.kbCommand.path))}
					>
						Copy
					</Button>
				</div>
			{/if}
		{/if}
		{#if background.problem !== undefined}
			<p class="text-sm text-state-error select-text">{background.problem}</p>
		{/if}
	</div>
</section>
