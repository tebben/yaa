<script lang="ts">
import { type Option, Select } from "@yaa/ui";
import type { ProjectConnectors } from "../overview/index.ts";
import type { AgentsController } from "./agents.svelte.ts";

// The project's Agents section: the agent its new chats start with when it
// is ready, without asking (docs/spec/05-agents-chat.md).
let {
	project,
	connectors,
	agents,
	chosen,
}: {
	project: string;
	connectors: ProjectConnectors;
	agents: AgentsController;
	chosen: string | undefined;
} = $props();

const options = $derived<Option[]>([
	{ value: "", label: "Ask each time" },
	...agents.listed.map(({ id, title }) => ({ value: id, label: title })),
]);
</script>

<section class="flex flex-col gap-2">
	<h2 class="px-3 font-medium text-text">Agents</h2>
	<div class="rounded-panel bg-menu">
		<div class="yaa-row flex items-center gap-3 px-3 py-2.5">
			<div class="min-w-0 flex-1">
				<p class="text-text">Default agent</p>
				<p class="text-sm text-text-muted">
					New chat starts with it when it is ready. New chat with… still asks.
				</p>
			</div>
			<div class="w-field shrink-0" data-nav-primary>
				<Select
					label="Default agent"
					value={chosen ?? ""}
					{options}
					onchange={(value) =>
						connectors.setDefaultAgent(
							project,
							value === "" ? undefined : value,
						)}
				/>
			</div>
		</div>
	</div>
</section>
