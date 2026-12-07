<script lang="ts">
import ArrowRightLeft from "@lucide/svelte/icons/arrow-right-left";
import Signal from "@lucide/svelte/icons/signal";
import User from "@lucide/svelte/icons/user";
import type { JiraIssueDetail } from "@yaa/contracts/jira";
import { Fact, Facts, Icon, Menu } from "@yaa/ui";
import AssigneePicker from "./AssigneePicker.svelte";
import type { Ticket } from "./ticket.svelte.ts";

// The ticket's status, who has it, its priority, sprint and labels. The
// first three change in place: a menu of the moves the workflow allows, a
// search of the people it can be given to, and a menu of the priorities.
let { ticket, detail }: { ticket: Ticket; detail: JiraIssueDetail } = $props();
let moving = $state(false);
let prioritising = $state(false);
const moves = $derived(
	detail.transitions.map(({ id, toStatus }) => ({
		value: id,
		label: toStatus,
	})),
);
const priorities = $derived(
	(ticket.priorities ?? []).map((name) => ({ value: name, label: name })),
);
</script>

<Facts>
	<Fact label="Status">
		<Menu
			icon={ArrowRightLeft}
			text={detail.state}
			label="Move to a status"
			items={moves}
			value=""
			empty="No moves from here"
			open={moving}
			onopenchange={(open) => (moving = open)}
			onselect={ticket.moveTo}
			side="bottom"
		/>
	</Fact>
	<Fact label="Assignee">
		{#if ticket.assigning}
			<AssigneePicker
				query={ticket.query}
				users={ticket.users}
				busy={ticket.busy}
				hasAssignee={detail.assignee !== null}
				onsearch={ticket.search}
				onpick={ticket.assign}
				oncancel={ticket.cancelAssign}
			/>
		{:else}
			<button
				type="button"
				class="pick"
				title="Change who has it"
				onclick={ticket.startAssign}
			>
				<Icon icon={User} class="size-3" />
				<span>{detail.assignee ?? "Nobody"}</span>
			</button>
		{/if}
	</Fact>
	<Fact label="Priority">
		<Menu
			icon={Signal}
			text={detail.priority ?? "None"}
			label="Change the priority"
			items={priorities}
			value={detail.priority ?? ""}
			empty={ticket.priorities === undefined
				? "Reading the priorities…"
				: "No priorities to choose"}
			open={prioritising}
			onopenchange={(open) => {
				prioritising = open;
				if (open) ticket.loadPriorities();
			}}
			onselect={ticket.setPriority}
			side="bottom"
		/>
	</Fact>
	{#if detail.sprint}
		<Fact label="Sprint"><span class="text">{detail.sprint}</span></Fact>
	{/if}
	{#if detail.labels.length > 0}
		<Fact label="Labels">
			{#each detail.labels as label (label)}
				<span class="label">{label}</span>
			{/each}
		</Fact>
	{/if}
</Facts>

<style>
.pick {
	display: inline-flex;
	align-items: center;
	gap: var(--spacing-1);
	min-width: 0;
	height: var(--spacing-control);
	padding: 0 var(--spacing-1_5);
	border-radius: var(--radius-control);
	color: var(--color-text-muted);
	outline-color: var(--color-focus);
}
.pick:hover {
	background: var(--color-hover);
	color: var(--color-text);
}
.pick span {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.text {
	padding: 0 var(--spacing-1_5);
}
.label {
	padding: 0 var(--spacing-2);
	border-radius: 9px;
	background: var(--color-pressed);
	color: var(--color-text-soft);
	font-size: var(--text-xs);
	line-height: 18px;
}
</style>
