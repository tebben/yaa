<script lang="ts">
import ExternalLink from "@lucide/svelte/icons/external-link";
import Send from "@lucide/svelte/icons/send";
import type { JiraIssueDetail } from "@yaa/contracts/jira";
import { Button, Icon, IconButton, type Option, Select } from "@yaa/ui";
import AssigneePicker from "./AssigneePicker.svelte";
import StatusPill from "./StatusPill.svelte";
import TypeIcon from "./TypeIcon.svelte";
import type { createTicketPanel } from "./ticket-panel.svelte.ts";

// The ticket in one glance: its title and status, what it is and who made it,
// and the few things to do with it: send it to the chat, move it to a status
// the workflow allows, and give it to someone.
let {
	tickets,
	ticket,
}: { tickets: ReturnType<typeof createTicketPanel>; ticket: JiraIssueDetail } =
	$props();

// The statuses the workflow allows from the current one.
const statuses = $derived<Option[]>(
	ticket.transitions.map(({ id, toStatus }) => ({
		value: id,
		label: toStatus,
	})),
);
const meta = $derived(
	[
		ticket.issueType,
		ticket.priority,
		ticket.sprint,
		ticket.reporter && `by ${ticket.reporter}`,
	]
		.filter(Boolean)
		.join(" · "),
);
</script>

<header class="summary">
	<div class="title">
		<TypeIcon type={ticket.issueType} />
		<span class="name">{ticket.title}</span>
		<StatusPill name={ticket.state} category={ticket.stateCategory} />
	</div>
	<div class="meta">
		<span><span class="mono">{ticket.key}</span> · {meta}</span>
		{#each ticket.labels as label (label)}
			<span class="label">{label}</span>
		{/each}
	</div>
	<div class="actions">
		<Button
			variant="primary"
			onclick={tickets.send}
			title={tickets.sent
				? "Sent to the chat"
				: "Ask the active chat's agent to work on it"}
		>
			<Icon icon={Send} class="size-3.5" />
			Work on it
		</Button>
		{#if ticket.transitions.length > 0}
			<Select
				label="Move to a status"
				placeholder="Move to…"
				value=""
				options={statuses}
				disabled={tickets.busy}
				onchange={(id) => id !== "" && tickets.moveTo(id)}
			/>
		{/if}
		{#if !tickets.assigning}
			<Button
				variant="ghost"
				onclick={tickets.startAssign}
				title="Change who has it"
			>
				{ticket.assignee ? `Assigned to ${ticket.assignee}` : "Unassigned"}
			</Button>
			<span class="end">
				<IconButton
					icon={ExternalLink}
					label="Open in the browser"
					shortcut={tickets.shortcut("jira.ticket.open")}
					onclick={tickets.open}
				/>
			</span>
		{/if}
	</div>
	{#if tickets.assigning}
		<AssigneePicker
			query={tickets.query}
			users={tickets.users}
			busy={tickets.busy}
			hasAssignee={ticket.assignee !== null}
			onsearch={tickets.search}
			onpick={tickets.assign}
			oncancel={tickets.cancelAssign}
		/>
	{/if}
</header>

<style>
.summary {
	display: flex;
	flex: none;
	flex-direction: column;
	gap: var(--spacing-1_5);
	padding: var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
}
.title {
	display: flex;
	align-items: flex-start;
	gap: var(--spacing-2);
}
.title :global(.type) {
	margin-top: var(--spacing-0_5);
}
.name {
	flex: 1;
	min-width: 0;
	color: var(--color-text);
	font-weight: var(--font-weight-medium);
	line-height: var(--leading-tight);
	overflow-wrap: anywhere;
}
.meta {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--spacing-1_5);
	padding-left: calc(var(--spacing-4) + var(--spacing-2));
	color: var(--color-text-muted);
	font-size: var(--text-3xs);
}
.mono {
	font-family: var(--font-mono);
}
.label {
	padding: 0 var(--spacing-2);
	border-radius: 9px;
	background: var(--color-pressed);
	color: var(--color-text-soft);
	line-height: 18px;
}
.actions {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--spacing-2);
	padding-top: var(--spacing-1);
}
.end {
	margin-left: auto;
}
</style>
