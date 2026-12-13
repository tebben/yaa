<script lang="ts">
import {
	Bot,
	FileExclamationPoint,
	Inbox,
	List,
	Plus,
	Workflow,
	Zap,
} from "@lucide/svelte";
import { IconButton } from "@yaa/ui";
import DrawerRow from "./DrawerRow.svelte";
import type { WorkflowsSection } from "./section.svelte.ts";

// The section's drawer: Inbox with its count, Runs, Triggers with how many
// are armed, Bots with how many listen, then the workflows by App and by
// project, an invalid or drafted one marked.
let { section }: { section: WorkflowsSection } = $props();
</script>

<div class="head">
	<span>Workflows</span>
	<IconButton
		icon={Plus}
		label="Add a workflow from a template"
		onclick={section.addTemplate}
	/>
</div>
<nav class="list" aria-label="Workflows">
	<DrawerRow
		icon={Inbox}
		label="Inbox"
		detail={section.waiting.length > 0
			? String(section.waiting.length)
			: undefined}
		urgent
		selected={section.isAt("inbox")}
		onclick={() => section.go({ kind: "inbox" })}
	/>
	<DrawerRow
		icon={List}
		label="Runs"
		selected={section.isAt("runs")}
		onclick={() => section.go({ kind: "runs" })}
	/>
	<DrawerRow
		icon={Zap}
		label="Triggers"
		detail={section.triggers.armed > 0
			? `${section.triggers.armed} armed`
			: undefined}
		selected={section.isAt("triggers")}
		onclick={() => section.go({ kind: "triggers" })}
	/>
	<DrawerRow
		icon={Bot}
		label="Bots"
		detail={section.bots.listening > 0
			? `${section.bots.listening} listening`
			: undefined}
		selected={section.isAt("bots") || section.isAt("bot")}
		onclick={() => section.go({ kind: "bots" })}
	/>
	{#each section.groups as group (group.title)}
		<div class="heading">{group.title}</div>
		{#each group.workflows as workflow (workflow.file)}
			<DrawerRow
				icon={workflow.errors.length > 0 ? FileExclamationPoint : Workflow}
				label={workflow.name}
				detail={workflow.draft
					? "draft"
					: workflow.errors.length > 0
						? "invalid"
						: undefined}
				urgent={workflow.errors.length > 0}
				title={workflow.file}
				selected={section.isAt("workflow", workflow.file)}
				onclick={() => section.go({ kind: "workflow", file: workflow.file })}
			/>
		{/each}
	{:else}
		<p class="empty">
			No workflows yet. Add one from a template, or ask an agent to write one.
		</p>
	{/each}
</nav>

<style>
.head,
.heading {
	display: flex;
	flex: none;
	align-items: center;
	justify-content: space-between;
	color: var(--color-text-muted);
	font-size: var(--text-2xs);
	font-weight: var(--font-weight-semibold);
	letter-spacing: 0.05em;
	text-transform: uppercase;
}
.head {
	height: var(--spacing-panel-header);
	padding: 0 var(--spacing-1) 0 var(--spacing-3);
	border-bottom: 1px solid
		color-mix(in srgb, var(--color-border) 75%, transparent);
}
.heading {
	padding: var(--spacing-3) var(--spacing-3) var(--spacing-1);
}
.list {
	flex: 1;
	min-height: 0;
	overflow-y: auto;
	padding: var(--spacing-1) 0;
}
.empty {
	margin: 0;
	padding: var(--spacing-2) var(--spacing-3);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
</style>
