<script lang="ts">
import type { PanelProps } from "@yaa/plugin-api/ui";
import { ResizeHandle } from "@yaa/ui";
import { untrack } from "svelte";
import EditorGroup from "./EditorGroup.svelte";
import EditorTabs from "./EditorTabs.svelte";
import {
	createEditorGroups,
	GROUP_MIN_PX,
	type GroupKey,
} from "./editor-groups.svelte.ts";
import type { EditorPanelController } from "./editor-panel.svelte.ts";

let { panel }: PanelProps = $props();
// A panel keeps its context for as long as it is open.
const context = untrack(() => panel);
const groups = createEditorGroups(context);
const id = $props.id();

// Each group's controller, once the group is made, for its tabs up here.
let editors = $state.raw<Partial<Record<GroupKey, EditorPanelController>>>({});
const shown = $derived<readonly GroupKey[]>(
	groups.split ? ["first", "second"] : ["first"],
);
let width = $state(0);
// The first group's width while the panel is split: as dragged, or half.
const first = $derived(
	Math.max(
		GROUP_MIN_PX,
		Math.min(groups.width ?? width / 2, width - GROUP_MIN_PX),
	),
);
const basis = (key: GroupKey) =>
	groups.split && key === "first" ? `${first}px` : undefined;
</script>

<div class="editor" bind:clientWidth={width}>
	<!-- The header moves into the panel's, so it needs a parent of its own. -->
	<div>
		<div class="header" {@attach context.header}>
			{#each shown as key (key)}
				{@const editor = editors[key]}
				<div
					class={["strip", { sized: basis(key) !== undefined }]}
					style:flex-basis={basis(key)}
					data-current={groups.split && groups.current === key}
					onpointerdowncapture={() => groups.focus(key)}
				>
					{#if editor}
						<EditorTabs
							{editor}
							{groups}
							group={key}
							keysFor={context.commands.keysFor}
						/>
					{/if}
				</div>
			{/each}
		</div>
	</div>
	{#if groups.problem}
		<p class="problem">{groups.problem}</p>
	{/if}
	<div class="groups">
		{#each shown as key (key)}
			<div
				id={`${id}-${key}`}
				class={["side", { sized: basis(key) !== undefined }]}
				style:flex-basis={basis(key)}
			>
				<EditorGroup
					{groups}
					group={key}
					keysFor={context.commands.keysFor}
					onready={(editor) => {
						editors = { ...editors, [key]: editor };
					}}
				/>
				{#if groups.split && key === "first"}
					<ResizeHandle
						label="Width of the left editor group"
						controls={`${id}-first`}
						value={first}
						defaultValue={width / 2}
						min={GROUP_MIN_PX}
						max={Math.max(GROUP_MIN_PX, width - GROUP_MIN_PX)}
						step={16}
						onchange={groups.resize}
						oncommit={groups.resized}
					/>
				{/if}
			</div>
		{/each}
	</div>
</div>

<style>
.editor {
	flex: 1;
	display: flex;
	flex-direction: column;
	height: 100%;
	min-height: 0;
}

.header {
	display: flex;
	height: 100%;
}

/* Each group's tabs sit over the group. */
.strip,
.side {
	position: relative;
	display: flex;
	flex: 1 1 0;
	min-width: 0;
}

.strip.sized,
.side.sized {
	flex: 0 0 auto;
}

.strip > :global(*) {
	flex: 1;
	min-width: 0;
}

.strip + .strip,
.side + .side {
	border-left: 1px solid var(--color-border);
}

/* While the panel is split, the group commands go to has its tabs marked. */
.strip[data-current="false"] {
	opacity: 0.7;
}

.groups {
	display: flex;
	flex: 1;
	min-height: 0;
}

.problem {
	padding: var(--spacing-2) var(--spacing-3);
	color: var(--color-state-error);
}
</style>
