<script lang="ts">
import type { JiraUser } from "@yaa/contracts/jira";
import { Button, TextField } from "@yaa/ui";

// Who has the ticket: a name is typed, Jira offers the people it can be
// given to, and one is picked. Nobody takes it away.
let {
	query,
	users,
	busy,
	hasAssignee,
	onsearch,
	onpick,
	oncancel,
}: {
	query: string;
	users: readonly JiraUser[];
	busy: boolean;
	hasAssignee: boolean;
	onsearch: (text: string) => void;
	onpick: (accountId: string | null) => void;
	oncancel: () => void;
} = $props();
</script>

<div class="picker">
	<div class="field">
		<span class="search">
			<TextField
				placeholder="Search people"
				aria-label="Assign to"
				value={query}
				oninput={(event) => onsearch(event.currentTarget.value)}
				onkeydown={(event) => {
					if (event.key === "Escape") oncancel();
				}}
				{@attach (input: HTMLInputElement) => input.focus()}
			/>
		</span>
		{#if hasAssignee}
			<Button disabled={busy} onclick={() => onpick(null)}>Unassign</Button>
		{/if}
		<Button variant="ghost" onclick={oncancel}>Cancel</Button>
	</div>
	{#if users.length > 0}
		<ul>
			{#each users as user (user.accountId)}
				<li>
					<button
						type="button"
						disabled={busy}
						onclick={() => onpick(user.accountId)}
					>
						{user.displayName}
						{#if user.email}
							<span>{user.email}</span>
						{/if}
					</button>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
.picker {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1);
	width: 100%;
}
.field {
	display: flex;
	align-items: center;
	gap: var(--spacing-1);
}
.search {
	flex: 1;
	min-width: 0;
}
ul {
	max-height: 10rem;
	overflow: hidden auto;
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-control);
	background: var(--color-raised);
}
li button {
	display: flex;
	align-items: baseline;
	gap: var(--spacing-2);
	width: 100%;
	height: var(--spacing-row);
	padding: 0 var(--spacing-2);
	color: var(--color-text-soft);
	text-align: left;
	outline-color: var(--color-focus);
}
li button:hover,
li button:focus-visible {
	background: var(--color-hover);
	color: var(--color-text);
}
li span {
	overflow: hidden;
	color: var(--color-text-muted);
	font-size: var(--text-3xs);
	text-overflow: ellipsis;
	white-space: nowrap;
}
</style>
