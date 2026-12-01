<script lang="ts">
import GitPullRequest from "@lucide/svelte/icons/git-pull-request";
import Lock from "@lucide/svelte/icons/lock";
import { Button, Icon } from "@yaa/ui";
import type { Absence } from "./request-source.svelte.ts";

// Why the panel shows no request: one centred card, as an empty view is.
let {
	absence,
	terms,
	onsignin,
}: {
	absence: Exclude<Absence, { kind: "loading" }>;
	terms: { plural: string };
	onsignin: () => void;
} = $props();
</script>

<div class="card" role="status">
	<span class="icon">
		<Icon
			icon={absence.kind === "signed-out" ? Lock : GitPullRequest}
			class="size-4"
		/>
	</span>
	{#if absence.kind === "signed-out"}
		<strong>The connector is signed out</strong>
		<p>Sign in to create {terms.plural} and see their checks.</p>
		<Button variant="primary" onclick={onsignin}>Open Connectors</Button>
	{:else if absence.kind === "no-remote"}
		<strong>No remote to open {terms.plural} on</strong>
		<p>
			The project's origin is not on a host a connector serves. Sign in to the
			host in Settings, under Connectors.
		</p>
		<Button onclick={onsignin}>Open Connectors</Button>
	{:else}
		<strong>Could not read the request</strong>
		<p>{absence.problem}</p>
	{/if}
</div>

<style>
.card {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: var(--spacing-2);
	padding: var(--spacing-4);
	text-align: center;
}
.icon {
	display: flex;
	align-items: center;
	justify-content: center;
	width: calc(var(--spacing-control) + var(--spacing-1));
	height: calc(var(--spacing-control) + var(--spacing-1));
	border-radius: var(--radius-control);
	background: var(--color-accent-soft);
	color: var(--color-accent);
}
strong {
	color: var(--color-text);
	font-weight: var(--font-weight-medium);
}
p {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
</style>
