<script lang="ts">
import Plus from "@lucide/svelte/icons/plus";
import Search from "@lucide/svelte/icons/search";
import Settings from "@lucide/svelte/icons/settings";
import SlidersHorizontal from "@lucide/svelte/icons/sliders-horizontal";
import Kanban from "@lucide/svelte/icons/square-kanban";
import X from "@lucide/svelte/icons/x";
import type { ProjectPanelProps } from "@yaa/plugin-api/ui";
import {
	Button,
	Icon,
	IconButton,
	IssueAbsence,
	NoticeCard,
	Segmented,
	Select,
	SetupSteps,
	TextField,
} from "@yaa/ui";
import { untrack } from "svelte";
import type { Facet } from "../board.ts";
import Board from "./Board.svelte";
import { createProjectJira } from "./project-jira.svelte.ts";
import StatusStrip from "./StatusStrip.svelte";
import TicketDetails from "./TicketDetails.svelte";
import TicketRow from "./TicketRow.svelte";

// The project's Jira tickets: a list or a board, with the statuses as
// switches, narrowed by text or by the person, type or sprint a ticket
// names. A ticket opens its details; its button starts a worktree, or opens
// the one that has it.
let { panel }: ProjectPanelProps = $props();
const jira = createProjectJira(untrack(() => panel));
const views = [
	{ value: "list", label: "List" },
	{ value: "board", label: "Board" },
];
// Everyone first, then the people the scope's tickets are given to.
const people = $derived([
	{ value: "", label: "Everyone" },
	...jira.people.map((name) => ({ value: name, label: name })),
]);
const facets = $derived(
	(["issueType", "sprint"] as const).flatMap((facet: Facet) => {
		const value = jira.filter[facet];
		return value === undefined ? [] : [{ facet, value }];
	}),
);
</script>

<section class="jira" aria-label="Jira">
	{#if jira.setup}
		<NoticeCard icon={Kanban} title="Jira is not set up yet">
			<SetupSteps steps={jira.setup.steps} />
			<Button
				variant="primary"
				onclick={() => jira.setup && jira.openSettings(jira.setup.target)}
			>
				<Icon icon={Settings} class="size-3.5" />
				Open project settings
			</Button>
		</NoticeCard>
	{:else if jira.absence?.kind === "loading"}
		<p class="note">Reading the tickets…</p>
	{:else if jira.absence}
		<IssueAbsence absence={jira.absence} onsignin={jira.signIn} />
	{:else}
		<div class="bar">
			<Segmented
				value={jira.view}
				options={views}
				label="How to show the tickets"
				onchange={jira.setView}
			/>
			<Select
				label="Assignee"
				value={jira.filter.assignee ?? ""}
				options={people}
				onchange={(value) => jira.setAssignee(value)}
			/>
			{#each facets as { facet, value } (facet)}
				<button
					type="button"
					class="facet"
					aria-label={`Stop filtering by ${value}`}
					onclick={() => jira.clear(facet)}
				>
					{value}
					<Icon icon={X} class="size-3" />
				</button>
			{/each}
			<span class="filter">
				<TextField
					icon={Search}
					placeholder="Filter"
					aria-label="Filter the tickets"
					bind:value={
						() => jira.filter.query,
						(text) => (jira.query = text ?? "")
					}
				/>
			</span>
			<Button onclick={() => jira.openSettings("projectKeys")}>
				<Icon icon={SlidersHorizontal} class="size-3.5" />
				Filters
			</Button>
			<IconButton
				icon={Plus}
				label="New issue"
				shortcut={panel.commands.keysFor("issue.new")}
				onclick={jira.newIssue}
			/>
		</div>
		<StatusStrip statuses={jira.statuses} ontoggle={jira.toggleStatus} />
		{#if jira.view === "board"}
			<Board
				columns={jira.columns}
				onopen={jira.open}
				onact={jira.act}
				ontoggle={jira.toggle}
			/>
		{:else}
			<ul>
				{#each jira.columns as column (column.name)}
					{#each column.rows as row (row.ticket.key)}
						<TicketRow
							fresh={row.fresh}
							ticket={row.ticket}
							worktree={row.worktree}
							onopen={() => jira.open(row.ticket.key)}
							onact={() => jira.act(row)}
							ontoggle={jira.toggle}
						/>
					{/each}
				{:else}
					<li class="note">No tickets here.</li>
				{/each}
			</ul>
		{/if}
		{#if jira.problem}
			<p class="problem" role="alert">{jira.problem}</p>
		{/if}
	{/if}
	{#if jira.opened}
		{#key jira.opened.key}
			<TicketDetails
				{panel}
				ticketKey={jira.opened.key}
				worktree={jira.opened.worktree}
				onact={jira.actOnOpened}
				onclose={jira.close}
			/>
		{/key}
	{/if}
</section>

<style>
.jira {
	display: flex;
	flex-direction: column;
	height: 100%;
	min-height: 0;
	container: jira / inline-size;
}
.bar {
	display: flex;
	flex: none;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--spacing-2);
	min-height: var(--spacing-panel-header);
	padding: var(--spacing-1) var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
}
.filter {
	flex: 1;
	min-width: 0;
	margin-left: auto;
	max-width: 14rem;
}
.facet {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-1);
	max-width: 10rem;
	height: var(--spacing-control);
	padding: 0 var(--spacing-2);
	overflow: hidden;
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-control);
	background: var(--color-selection);
	color: var(--color-text);
	font-size: var(--text-xs);
	text-overflow: ellipsis;
	white-space: nowrap;
	outline-color: var(--color-focus);
}
ul {
	flex: 1;
	min-height: 0;
	overflow: hidden auto;
}
.note,
.problem {
	padding: var(--spacing-3);
	color: var(--color-text-muted);
}
.problem {
	color: var(--color-state-error);
	font-size: var(--text-xs);
}
</style>
