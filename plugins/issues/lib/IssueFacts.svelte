<script lang="ts">
import Plus from "@lucide/svelte/icons/plus";
import User from "@lucide/svelte/icons/user";
import type { IssueDetail } from "@yaa/contracts/issue-tracker";
import { Fact, Facts, LabelChip, Menu } from "@yaa/ui";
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
			<LabelChip
				{name}
				disabled={issue.busy}
				onremove={() => issue.removeLabel(name)}
			/>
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
