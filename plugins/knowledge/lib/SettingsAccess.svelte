<script lang="ts">
import type { Space } from "@yaa/contracts/kb";
import { Checkbox } from "@yaa/ui";
import HomeGroup from "./HomeGroup.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";

// Who reads a space: only the user, or the user and the readers checked:
// projects' agents, bots, other apps through yaa-kb, and plugins let in.
let { knowledge, space }: { knowledge: Knowledge; space: Space } = $props();

const KIND = { project: "project agents", bot: "bot", client: "yaa-kb" };
const shared = $derived(space.privacy === "agents");
</script>

<HomeGroup title="Access">
	<div class="row">
		<button
			type="button"
			aria-pressed={!shared}
			class={["dot", { on: !shared }]}
			aria-label="Private"
			onclick={() => void knowledge.updateSpace(space.id, { privacy: "local" })}
		></button>
		<span class="text">
			<span class="title">Private</span>
			<span class="note">Only you. No agents, bots or apps.</span>
		</span>
	</div>
	<div class="row">
		<button
			type="button"
			aria-pressed={shared}
			class={["dot", { on: shared }]}
			aria-label="Shared"
			onclick={() =>
				void knowledge.updateSpace(space.id, { privacy: "agents" })}
		></button>
		<span class="text">
			<span class="title">Shared</span>
			<span class="note">You and the readers checked below</span>
			<span class="readers">
				{#if space.kind === "project"}
					<label class="reader">
						<Checkbox
							checked
							disabled
							label={`${space.name} project agents`}
							onchange={() => undefined}
						/>
						{space.name} <span class="kind">project agents</span>
					</label>
				{/if}
				{#each knowledge.readers as reader (reader.principal)}
					<label class="reader">
						<Checkbox
							checked={reader.granted}
							disabled={!shared}
							label={`${reader.name} ${KIND[reader.kind]}`}
							onchange={(on) =>
								void knowledge.grant(space.id, reader.principal, on)}
						/>
						{reader.kind === "client" ? "Other apps" : reader.name}
						<span class="kind">{KIND[reader.kind]}</span>
					</label>
				{/each}
				{#each knowledge.pluginGrants as grant (grant.plugin)}
					<label class="reader">
						<Checkbox
							checked
							label={`${grant.plugin} plugin`}
							onchange={() => void knowledge.revoke(space.id, grant.plugin)}
						/>
						{grant.plugin} <span class="kind">plugin</span>
					</label>
				{/each}
			</span>
		</span>
	</div>
</HomeGroup>

<style>
.row {
	display: flex;
	align-items: flex-start;
	gap: var(--spacing-3);
	padding: var(--spacing-2_5) var(--spacing-3);
	border-top: 1px solid var(--color-border);
}
.row:first-child {
	border-top: 0;
}
.dot {
	flex: none;
	width: var(--spacing-3_5);
	height: var(--spacing-3_5);
	margin-top: var(--spacing-0_5);
	padding: 0;
	border: 1px solid var(--color-border-strong);
	border-radius: 50%;
	background: var(--color-raised);
	cursor: pointer;
}
.on {
	border: 4px solid var(--color-accent);
	background: var(--color-chrome);
}
.text {
	display: flex;
	flex-direction: column;
	min-width: 0;
}
.title {
	font-size: var(--text-sm);
}
.note {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.readers {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1_5);
	margin-top: var(--spacing-2);
}
.reader {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	font-size: var(--text-sm);
}
.kind {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
</style>
