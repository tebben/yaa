<script lang="ts">
import { Lock } from "@lucide/svelte";
import type { SpacePrivacy } from "@yaa/contracts/kb";
import type { Snippet } from "svelte";

// Who reads a space: only the user, on this machine, or the user and the
// readers they tick, which `readers` lists under that choice while it is
// picked (docs/spec/16-knowledge-base.md, Spaces and grants). Without
// `readers`, as for a new space, the choices say the readers come later.
let {
	value,
	name,
	onchange,
	readers,
}: {
	value: SpacePrivacy;
	// The space's name, as the choices say it.
	name: string;
	onchange: (value: SpacePrivacy) => void;
	readers?: Snippet;
} = $props();

const choices = $derived([
	{
		value: "local" as const,
		icon: Lock,
		title: "Only you",
		text:
			readers === undefined
				? "Only local models read it. You can open it up later."
				: "Nothing here leaves this machine. Only local models read it.",
	},
	{
		value: "agents" as const,
		icon: undefined,
		title: "You and the readers you tick",
		text:
			readers === undefined
				? "Tick projects' agents, bots or yaa-kb apps next, in Settings."
				: "Their models may run in the cloud. Your own agent may then also read scans and describe documents here, if you pick it under Processing.",
	},
]);
</script>

<fieldset class="choices" aria-label={`Who reads ${name}`}>
	{#each choices as choice (choice.value)}
		{@const chosen = value === choice.value}
		<div class="choice" class:chosen>
			<button
				type="button"
				aria-pressed={chosen}
				class="pick"
				onclick={() => onchange(choice.value)}
			>
				<span class="dot" aria-hidden="true"></span>
				<span class="text">
					<span class="title"
						>{#if choice.icon}
							<choice.icon size={14} />
						{/if}
						{choice.title}</span
					>
					<span class="detail">{choice.text}</span>
				</span>
			</button>
			{#if chosen && choice.value === "agents" && readers}
				<div class="readers">{@render readers()}</div>
			{/if}
		</div>
	{/each}
</fieldset>

<style>
.choices {
	min-width: 0;
	margin: 0;
	padding: 0;
	border: 0;
	display: flex;
	flex-direction: column;
	gap: var(--spacing-2);
}
.choice {
	overflow: hidden;
	border: 1px solid var(--color-border);
	border-radius: var(--radius-control);
	background: var(--color-menu);
}
.choice.chosen {
	border-color: var(--color-accent);
}
.pick {
	display: flex;
	align-items: flex-start;
	gap: var(--spacing-3);
	width: 100%;
	padding: var(--spacing-3);
	text-align: left;
}
.pick:hover {
	background: var(--color-hover);
}
.dot {
	flex: none;
	width: var(--spacing-3_5);
	height: var(--spacing-3_5);
	margin-top: var(--spacing-0_5);
	border: 1px solid var(--color-border-strong);
	border-radius: 50%;
}
.chosen .dot {
	border: 4px solid var(--color-accent);
}
.text {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1);
}
.title {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
	font-size: var(--text-sm);
	font-weight: var(--font-weight-medium);
}
.detail {
	color: var(--color-text-soft);
	font-size: var(--text-xs);
}
.readers {
	border-top: 1px solid var(--color-border);
}
</style>
