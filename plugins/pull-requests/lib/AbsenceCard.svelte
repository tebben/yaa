<script lang="ts">
import GitPullRequest from "@lucide/svelte/icons/git-pull-request";
import Lock from "@lucide/svelte/icons/lock";
import { Button, NoticeCard } from "@yaa/ui";
import type { Absence } from "./request-source.svelte.ts";

// Why the panel shows no request.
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

{#if absence.kind === "signed-out"}
	<NoticeCard
		icon={Lock}
		title="The connector is signed out"
		text={`Sign in to create ${terms.plural} and see their checks.`}
	>
		<Button variant="primary" onclick={onsignin}>Open Connectors</Button>
	</NoticeCard>
{:else if absence.kind === "no-remote"}
	<NoticeCard
		icon={GitPullRequest}
		title={`No remote to open ${terms.plural} on`}
		text="The project's origin is not on a host a connector serves. Sign in to the host in Settings, under Connectors."
	>
		<Button onclick={onsignin}>Open Connectors</Button>
	</NoticeCard>
{:else}
	<NoticeCard
		icon={GitPullRequest}
		title="Could not read the request"
		text={absence.problem}
	/>
{/if}
