<script lang="ts">
import Plus from "@lucide/svelte/icons/plus";
import User from "@lucide/svelte/icons/user";
import X from "@lucide/svelte/icons/x";
import type { IssueDetail } from "@yaa/contracts/issue-tracker";
import { Fact, Facts, Icon, Menu } from "@yaa/ui";
import type { Issue } from "./issue.svelte.ts";

// Who has the issue and its labels, each changed in place: a menu of the
// repository's people, and a menu of its labels beside the ones it has.
let { issue, detail }: { issue: Issue; detail: IssueDetail } = $props();
let assigning = $state(false);
let labelling = $state(false);
const NOBODY = "";
const people = $derived(
	issue.people === undefined
		? []
		: [
				{ value: NOBODY, label: "Nobody" },
				...issue.people.map((name) => ({ value: name, label: name })),
			],
);
const others = $derived(
	(issue.otherLabels ?? []).map((name) => ({ value: name, label: name })),
);
</script>

<Facts>
	<Fact label="Assignee">
		<Menu
			icon={User}
			text={detail.assignee ?? "Nobody"}
			label="Assign the issue"
			items={people}
			value={detail.assignee ?? NOBODY}
			empty="Reading the people…"
			open={assigning}
			onopenchange={(open) => {
				assigning = open;
				if (open) issue.loadPeople();
			}}
			onselect={(name) => issue.assign(name === NOBODY ? null : name)}
			side="bottom"
		/>
	</Fact>
	<Fact label="Labels">
		{#each detail.labels as name (name)}
			<span class="label">
				{name}
				<button
					type="button"
					aria-label={`Remove the label ${name}`}
					disabled={issue.busy}
					onclick={() => issue.removeLabel(name)}
				>
					<Icon icon={X} class="size-3" />
				</button>
			</span>
		{/each}
		<Menu
			icon={Plus}
			label="Add a label"
			items={others}
			value=""
			empty={issue.otherLabels === undefined
				? "Reading the labels…"
				: "No other labels"}
			open={labelling}
			onopenchange={(open) => {
				labelling = open;
				if (open) issue.loadLabels();
			}}
			onselect={issue.addLabel}
			side="bottom"
		/>
	</Fact>
</Facts>

<style>
.label {
	display: inline-flex;
	align-items: center;
	gap: var(--spacing-0_5);
	padding: 0 var(--spacing-1) 0 var(--spacing-2);
	border-radius: 9px;
	background: var(--color-pressed);
	color: var(--color-text-soft);
	font-size: var(--text-xs);
	line-height: 18px;
}
.label button {
	display: flex;
	border-radius: 9px;
	color: var(--color-text-muted);
	outline-color: var(--color-focus);
}
.label button:hover {
	color: var(--color-text);
}
</style>
