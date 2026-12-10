<script lang="ts">
import Sparkles from "@lucide/svelte/icons/sparkles";
import { Button, Icon, Kbd, Menu } from "@yaa/ui";
import { type AgentsController, modelOptions } from "../settings/index.ts";
import type { NewIssueController } from "./new-issue.svelte.ts";

// The foot, every control the `control` height on one top edge: Draft with
// AI joined to its model's menu on the left, the two ways to create on the
// right, each with its keys. When a long model name leaves no room, the two
// ways to create wrap to a second line, still on the right.
let {
	form,
	agents,
	keys,
}: {
	form: NewIssueController;
	agents: AgentsController;
	keys: (command: string) => readonly string[];
} = $props();

let picking = $state(false);
const models = $derived(
	modelOptions(
		agents.listed.map(({ id, title }) => ({
			id,
			title,
			report: agents.report(id),
		})),
		form.model,
	),
);
const blocked = $derived(
	form.title.trim() === "" ||
		form.tracker.kind !== "found" ||
		form.tracker.meta === undefined ||
		form.blockers.missing.length > 0 ||
		form.blockers.unsupported.length > 0 ||
		form.creating,
);
</script>

<div
	class="flex flex-wrap items-start gap-2 border-t border-border px-3 py-2.5"
>
	<div
		class={[
			"inline-flex h-control shrink-0 items-center rounded-control border",
			form.needsModel ? "border-state-attention" : "border-accent/50",
		]}
	>
		{#if form.drafting}
			<button
				type="button"
				class="inline-flex h-full items-center gap-1.5 px-2 text-sm text-text-soft outline-focus hover:bg-accent-soft focus-visible:outline-1"
				onclick={form.stopDraft}
			>
				<Icon icon={Sparkles} class="size-3.5 text-accent" />
				Drafting… Stop
				<Kbd keys={keys("newIssue.back")} />
			</button>
		{:else}
			<button
				type="button"
				class="inline-flex h-full items-center gap-1.5 px-2 text-sm text-accent outline-focus hover:bg-accent-soft focus-visible:outline-1"
				onclick={() => void form.draft()}
			>
				<Icon icon={Sparkles} class="size-3.5" />
				{form.draftedBy ? "Redraft with AI" : "Draft with AI"}
				<Kbd keys={keys("newIssue.draft")} />
			</button>
		{/if}
		<span class="h-full border-l border-accent/50"></span>
		<Menu
			text={form.model?.model ?? "Pick a model"}
			label="Issue model"
			items={models.options}
			value={models.value}
			empty="No agent is connected"
			open={picking || form.needsModel}
			onopenchange={(open) => {
				if (open) agents.checkAll();
				picking = open;
				if (!open) form.stopAskingModel();
			}}
			onselect={(picked) => form.setModel(models.choose(picked) ?? null)}
		/>
	</div>
	<div class="ml-auto flex shrink-0 gap-2">
		<Button
			variant="ghost"
			disabled={blocked}
			onclick={() => void form.create(true)}
		>
			Create and start worktree
			<Kbd keys={keys("newIssue.createAndStart")} />
		</Button>
		<Button
			variant="primary"
			disabled={blocked}
			onclick={() => void form.create(false)}
		>
			{form.failure ? "Try again" : "Create"}
			<Kbd keys={keys("newIssue.create")} />
		</Button>
	</div>
</div>
