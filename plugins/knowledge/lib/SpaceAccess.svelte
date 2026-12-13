<script lang="ts">
import { Lock } from "@lucide/svelte";
import type { Space } from "@yaa/contracts/kb";
import { Switch } from "@yaa/ui";
import Group from "./Group.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";

// Who reads a space: whether agents may at all, then for Work and plugins'
// spaces a switch per project whose agents may; for the others, what their
// privacy says.
let { knowledge, space }: { knowledge: Knowledge; space: Space } = $props();
</script>

<Group title="Access">
	<div class="row">
		<span class="text">
			<span class="name">Agents may read it</span>
			<span class="note"
				>Off keeps it local only: no cloud agent, agent OCR or agent summary
				ever reads it.</span
			>
		</span>
		<Switch
			checked={space.privacy === "agents"}
			label={`Agents may read ${space.name}`}
			onchange={(on) =>
				void knowledge.updateSpace(space.id, {
					privacy: on ? "agents" : "local",
				})}
		/>
	</div>
	{#if space.privacy === "local"}
		<p class="row note">
			<Lock size={14} /> Only you and local models read {space.name}. Agents
			never do.
		</p>
	{:else if space.kind === "project"}
		<p class="row note">
			The agents of this project's worktrees read it. Other projects never do.
		</p>
	{:else}
		{#each knowledge.projects as project (project.id)}
			{@const granted = knowledge.grants.includes(project.id)}
			<div class="row">
				<span class="text">
					<span class="name">{project.name}</span>
					<span class="note"
						>{granted
							? `Its agents read ${space.name}.`
							: `Its agents do not read ${space.name}.`}</span
					>
				</span>
				<Switch
					checked={granted}
					label={`${project.name} may read ${space.name}`}
					onchange={(on) => void knowledge.grant(space.id, project.id, on)}
				/>
			</div>
		{:else}
			<p class="row note">Add a project to let its agents read {space.name}.</p>
		{/each}
	{/if}
</Group>

<style>
.row {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	margin: 0;
	padding: var(--spacing-2_5) var(--spacing-3_5);
}
.text {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-width: 0;
}
.name {
	color: var(--color-text);
}
.note {
	color: var(--color-text-soft);
	font-size: var(--text-sm);
}
</style>
