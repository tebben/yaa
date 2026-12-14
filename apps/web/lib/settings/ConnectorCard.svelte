<script lang="ts">
import Plug from "@lucide/svelte/icons/plug";
import { Button, Icon } from "@yaa/ui";
import ConnectorForm from "./ConnectorForm.svelte";
import ConnectorReportDetails from "./ConnectorReportDetails.svelte";
import ConnectorUsers from "./ConnectorUsers.svelte";
import {
	connectorCategoryLabels,
	connectorHasErrorHost,
	connectorStateLabels,
	type ListedConnector,
} from "./connector-groups.ts";
import type { ConnectorsController } from "./connectors.svelte.ts";
import DeviceSignIn from "./DeviceSignIn.svelte";

// One connector: status, CLI hosts or account details, categories and auth.
let {
	connector,
	connectors,
	usedBy,
	onopen,
}: {
	connector: ListedConnector;
	connectors: ConnectorsController;
	// The projects that use it, each a link to its settings.
	usedBy: readonly { id: string; name: string }[];
	onopen(project: string): void;
} = $props();

const report = $derived(connectors.report(connector.id));
const checking = $derived(connectors.checking(connector.id));
const busy = $derived(connectors.busy(connector.id));
const formOpen = $derived(connectors.isFormOpen(connector.id));
const formError = $derived(connectors.formError(connector.id));
const hasErrorHost = $derived(connectorHasErrorHost(report));
</script>

<section
	class="flex flex-col gap-2 rounded-panel bg-menu p-3"
	aria-label={connector.title}
	data-reveal={connector.id}
>
	<div class="flex items-center gap-3">
		<div class="flex items-center gap-2">
			<Icon
				icon={connector.icon ?? Plug}
				class="size-4 shrink-0 text-text-soft"
			/>
			<h2 class="font-medium text-text">{connector.title}</h2>
		</div>
		<p
			class={[
				"flex-1 text-sm",
				report?.state === "connected" && !checking
					? "text-state-done"
					: "text-text-muted",
				report &&
					report.state !== "connected" &&
					!checking &&
					"text-state-attention",
			]}
			role="status"
		>
			{checking ? "Checking…" : report && connectorStateLabels[report.state]}
		</p>
		{#if connector.auth.kind === "form" && !formOpen}
			{#if report?.state === "connected"}
				<Button
					disabled={busy || checking}
					onclick={() => connectors.openForm(connector.id)}
				>
					Configure
				</Button>
				<Button
					disabled={busy || checking}
					onclick={() => connectors.signOut(connector.id)}
				>
					Sign out
				</Button>
			{:else if report && report.state !== "missing"}
				<Button
					disabled={busy || checking}
					onclick={() => connectors.openForm(connector.id)}
				>
					Sign in
				</Button>
			{/if}
		{:else if connector.auth.kind === "terminal"}
			{#if report?.state === "signed-out" || hasErrorHost}
				<Button
					disabled={busy || checking}
					onclick={() => connectors.signInTerminal(connector.id)}
				>
					Sign in
				</Button>
			{/if}
			{#if report?.state === "connected" && connector.auth.logout !== undefined}
				<Button
					disabled={busy || checking}
					onclick={() => connectors.signOut(connector.id)}
				>
					Sign out
				</Button>
			{/if}
		{:else if connector.auth.kind === "none"}
			{#if report?.state === "signed-out"}
				<Button
					disabled={busy || checking}
					onclick={() => connectors.signInNone(connector.id)}
				>
					Sign in
				</Button>
			{:else if report?.state === "connected"}
				<Button
					disabled={busy || checking}
					onclick={() => connectors.signOut(connector.id)}
				>
					Sign out
				</Button>
			{/if}
		{/if}
		<Button disabled={checking} onclick={() => connectors.check(connector.id)}>
			Check again
		</Button>
	</div>
	{#if connector.description}
		<p class="text-sm text-text-soft">{connector.description}</p>
	{/if}
	{#if report?.state === "connected" || report?.state === "signed-out"}
		<ConnectorReportDetails {report} />
		{#if report.state === "signed-out" && report.device !== undefined}
			<DeviceSignIn
				device={report.device}
				oncopy={connectors.copy}
				onrenew={() => connectors.openForm(connector.id)}
			/>
		{/if}
	{:else if report?.state === "missing" || report?.state === "failed"}
		<p class="whitespace-pre-wrap text-text-soft select-text">
			{report.problem}
		</p>
	{/if}
	<ConnectorUsers projects={usedBy} {onopen} />
	<p class="text-sm text-text-muted">
		{connector.categories
			.map((category) => connectorCategoryLabels[category])
			.join(" · ")}
	</p>
	{#if formOpen && connector.auth.kind === "form"}
		<div class="border-t border-border pt-3">
			<ConnectorForm
				auth={connector.auth}
				{busy}
				error={formError}
				onsubmit={(values) => connectors.signInForm(connector.id, values)}
				oncancel={() => connectors.closeForm(connector.id)}
			/>
		</div>
	{/if}
</section>
