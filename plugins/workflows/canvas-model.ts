import type { Edge, Node } from "@xyflow/svelte";
import {
	stepPorts,
	type WorkflowCatalog,
	type WorkflowDefinition,
} from "@yaa/contracts/workflow";
import { type GraphChange, hasInside } from "./editing.ts";
import { canvasEdges, layoutSteps } from "./layout.ts";
import { type StepKind, stepKind, stepSummary } from "./step-kinds.ts";

// What the editor's canvas draws (docs/spec/10-workflows.md, The editor):
// a node per step, placed by the layout, and a line per link.

export type StepNodeData = {
	title: string;
	kind: StepKind;
	summary: string;
	ports: readonly string[];
	// Leads into its inside: a loop's body or a parallel step's branches.
	inside: boolean;
	// A loop, which its body's end leads back to.
	loop: boolean;
	problems: number;
	// In a drafted change: new or changed.
	drafted: "added" | "changed" | null;
};

export type StepNode = Node<StepNodeData, "step">;

export const canvasNodes = (
	definition: WorkflowDefinition,
	options: {
		selected: string | null;
		problems: (step: string) => number;
		change: GraphChange | null;
		// A drafted change is looked at, not edited.
		locked: boolean;
		catalog: WorkflowCatalog;
	},
): StepNode[] => {
	const placed = layoutSteps(definition);
	return Object.entries(definition.steps).map(([id, step]) => ({
		id,
		type: "step",
		position: placed.get(id) ?? { x: 0, y: 0 },
		selected: id === options.selected,
		draggable: !options.locked,
		connectable: !options.locked,
		data: {
			title: step.title ?? stepKind(step, options.catalog).label,
			kind: stepKind(step, options.catalog),
			summary: stepSummary(step),
			ports: stepPorts(step),
			inside: hasInside(step.type),
			loop: step.type === "repeat" || step.type === "forEach",
			problems: options.problems(id),
			drafted: options.change?.added.includes(id)
				? "added"
				: options.change?.changed.includes(id)
					? "changed"
					: null,
		},
	}));
};

export const canvasLinks = (
	definition: WorkflowDefinition,
	selected: { step: string; port: string } | null,
): Edge[] =>
	canvasEdges(definition).map((edge) => {
		const step = definition.steps[edge.from];
		const named =
			edge.kind !== "port" ||
			(step !== undefined && stepPorts(step).length > 1);
		return {
			id: edge.id,
			source: edge.from,
			target: edge.to,
			sourceHandle: edge.kind === "again" ? "next" : edge.port,
			targetHandle: edge.kind === "again" ? "again" : "in",
			...(named ? { label: edge.port } : {}),
			class: `link ${edge.kind}`,
			selectable: edge.kind === "port",
			selected:
				edge.kind === "port" &&
				selected?.step === edge.from &&
				selected.port === edge.port,
		};
	});
