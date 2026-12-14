<script lang="ts">
import CircleAlert from "@lucide/svelte/icons/circle-alert";
import type { ConnectorReport } from "@yaa/contracts/connectors";
import type { PluginConnector } from "@yaa/contracts/plugin-manifest";
import { Button, Icon } from "@yaa/ui";
import ConnectorForm from "./ConnectorForm.svelte";
import type { ConnectorsController } from "./connectors.svelte.ts";
import DeviceSignIn from "./DeviceSignIn.svelte";

// Signing in to the project's issue tracker right under its choice: the
// connector's form, its terminal command or its one button.
let {
	tracker,
	report,
	connectors,
}: {
	tracker: PluginConnector;
	report: ConnectorReport;
	connectors: ConnectorsController;
} = $props();

const busy = $derived(connectors.busy(tracker.id));
const problem = $derived(
	report.state === "missing" || report.state === "failed"
		? report.problem
		: undefined,
);
</script>

<div
	class="mx-3 flex flex-col gap-3 rounded-panel bg-menu p-3"
	data-reveal="sign-in"
>
	<p class="flex items-center gap-2 text-text-soft">
		<Icon icon={CircleAlert} class="size-4 text-state-attention" />
		<span
			><strong class="font-medium text-text"
				>{tracker.title} is not connected.</strong
			>
			Sign in to continue.</span
		>
	</p>
	{#if problem}
		<p class="whitespace-pre-wrap text-sm text-text-soft select-text">
			{problem}
		</p>
	{/if}
	{#if report.state === "signed-out" && report.device !== undefined}
		<DeviceSignIn
			device={report.device}
			oncopy={connectors.copy}
			onrenew={() => connectors.check(tracker.id)}
		/>
	{:else if tracker.auth.kind === "form"}
		<ConnectorForm
			auth={tracker.auth}
			{busy}
			error={connectors.formError(tracker.id)}
			onsubmit={(values) => connectors.signInForm(tracker.id, values)}
		/>
	{:else if tracker.auth.kind === "terminal"}
		<p class="text-sm text-text-soft">
			Run <code class="font-mono text-text">{tracker.auth.login}</code> in a
			terminal.
		</p>
		<div>
			<Button
				variant="primary"
				disabled={busy}
				onclick={() => connectors.signInTerminal(tracker.id)}
			>
				Sign in in a terminal
			</Button>
		</div>
	{:else}
		<div>
			<Button
				variant="primary"
				disabled={busy}
				onclick={() => connectors.signInNone(tracker.id)}
			>
				Sign in
			</Button>
		</div>
	{/if}
	{#if problem || tracker.auth.kind === "terminal"}
		<div>
			<Button onclick={() => connectors.check(tracker.id)}>Check again</Button>
		</div>
	{/if}
</div>
