<script lang="ts">
import CircleCheck from "@lucide/svelte/icons/circle-check";
import { Icon, type Option, Select } from "@yaa/ui";
import { untrack } from "svelte";
import type { ProjectConnectors } from "../overview/index.ts";
import type { ConnectorsController } from "./connectors.svelte.ts";
import ProjectRow from "./ProjectRow.svelte";
import TrackerFields from "./TrackerFields.svelte";
import TrackerSignIn from "./TrackerSignIn.svelte";

// The project's issue tracker: the choice, signing in to it right under it,
// then the fields it asks of the project (docs/spec/04-connectors.md).
let {
	project,
	connectors,
	accounts,
}: {
	project: string;
	connectors: ProjectConnectors;
	accounts: ConnectorsController;
} = $props();

const tracker = $derived(connectors.trackerOf(project));
const report = $derived(tracker && accounts.report(tracker.id));
const trackers = $derived<Option[]>([
	{ value: "", label: "None" },
	...connectors
		.trackers(project)
		.map(({ id, title }) => ({ value: id, label: title })),
]);

// Asks once for the chosen tracker's sign-in, when nothing has yet.
$effect(() => {
	const id = tracker?.id;
	if (id === undefined) return;
	untrack(() => {
		if (accounts.report(id) === undefined) void accounts.check(id);
	});
});
</script>

<ProjectRow title="Issue tracker" reveal="tracker">
	{#snippet detail()}
		{#if report?.state === "connected"}
			<p class="flex items-center gap-1 text-sm text-text-muted">
				<Icon icon={CircleCheck} class="size-3.5 text-state-done" />
				{report.account ? `Connected as ${report.account}` : "Connected"}
			</p>
		{:else}
			<p class="text-sm text-text-muted">
				Where this project's issues come from.
			</p>
		{/if}
	{/snippet}
	<div class="w-field">
		<Select
			label="Issue tracker"
			value={tracker?.id ?? ""}
			options={trackers}
			onchange={(value) =>
				connectors.setTracker(project, value === "" ? null : value)}
		/>
	</div>
</ProjectRow>
{#if tracker &&
	report &&
	report.state !== "connected" &&
	!accounts.checking(tracker.id)}
	<TrackerSignIn {tracker} {report} connectors={accounts} />
{:else if tracker && report?.state === "connected"}
	<TrackerFields {project} {connectors} {tracker} />
{/if}
