<script lang="ts">
import Plus from "@lucide/svelte/icons/plus";
import Send from "@lucide/svelte/icons/send";
import type { PanelProps } from "@yaa/plugin-api/ui";
import { Button, Icon, IconButton } from "@yaa/ui";
import { untrack } from "svelte";
import TicketView from "./TicketView.svelte";
import { createTicketPanel } from "./ticket-panel.svelte.ts";

// The ticket the worktree was started from, with sending it to the
// worktree's chat as the primary action (docs/spec/04-connectors.md).
let { panel }: PanelProps = $props();
const view = createTicketPanel(untrack(() => panel));
</script>

{#snippet primary()}
	<Button
		variant="primary"
		onclick={view.send}
		title={view.sent
			? "Sent to the chat"
			: "Ask the active chat's agent to work on it"}
	>
		<Icon icon={Send} class="size-3.5" />
		{view.sent ? "Sent to the chat" : "Work on it"}
	</Button>
	<IconButton
		icon={Plus}
		label="New issue"
		shortcut={panel.commands.keysFor("issue.new")}
		onclick={panel.newIssue.open}
	/>
{/snippet}

<TicketView ticket={view.ticket} {primary} keys={view.keys} />
