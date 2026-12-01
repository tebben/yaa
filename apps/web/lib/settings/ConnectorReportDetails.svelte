<script lang="ts">
import type { ConnectorReport } from "@yaa/contracts/connectors";
import { connectorAccountLine } from "./connector-groups.ts";

// Version/account line, CLI hosts, metadata details and sign-in instructions.
let {
	report,
}: {
	report: Extract<ConnectorReport, { state: "connected" | "signed-out" }>;
} = $props();

const accountLine = $derived(connectorAccountLine(report));
</script>

{#if accountLine}
	<p class="text-sm text-text-soft">{accountLine}</p>
{/if}
{#if report.hosts && report.hosts.length > 0}
	<ul class="flex flex-col gap-1 text-sm">
		{#each report.hosts as host (host.host)}
			<li class="flex flex-wrap items-center gap-x-2 text-text-soft">
				<span class="font-mono text-text">{host.host}</span>
				{#if host.account}
					<span>· {host.account}</span>
				{/if}
				<span
					class={host.state === "connected"
						? "text-state-done"
						: "text-state-attention"}
				>
					{host.state === "connected" ? "Connected" : (host.problem ?? "Error")}
				</span>
			</li>
		{/each}
	</ul>
{/if}
{#if report.details}
	<dl class="flex flex-wrap gap-x-4 gap-y-1 text-sm text-text-muted">
		{#each Object.entries(report.details) as [key, detail] (key)}
			<div class="flex gap-1">
				<dt>{key}:</dt>
				<dd class="text-text-soft select-text">{detail}</dd>
			</div>
		{/each}
	</dl>
{/if}
{#if report.state === "signed-out"}
	<p class="text-text-soft select-text">{report.how}</p>
{/if}
