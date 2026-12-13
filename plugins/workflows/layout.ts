import { Graph, layout } from "@dagrejs/dagre";
import {
	type StepPosition,
	stepEdges,
	type WorkflowDefinition,
} from "@yaa/contracts/workflow";

// Where the editor's canvas draws each step (docs/spec/10-workflows.md, The
// editor): top to bottom by dagre, except a step the user dragged, which
// stays where it was put.

// The node's size, as the `workflowNode` tokens draw it.
export const NODE_WIDTH = 240;
export const NODE_HEIGHT = 56;

// A line on the canvas: a port to its step, a repeat into its body, or the
// end of a body back to its repeat for the next round.
export type CanvasEdge = {
	id: string;
	from: string;
	to: string;
	port: string;
	kind: "port" | "body" | "again";
};

// The steps a repeat's body runs through, and the ones it ends at.
const bodyEnds = (definition: WorkflowDefinition, repeat: string) => {
	const step = definition.steps[repeat];
	if (step?.type !== "repeat") return [];
	const ends: string[] = [];
	const seen = new Set<string>();
	const queue = [step.with.body];
	while (queue.length > 0) {
		const id = queue.shift() as string;
		const one = definition.steps[id];
		if (one === undefined || seen.has(id)) continue;
		seen.add(id);
		const next = stepEdges(one).map(([, target]) => target);
		if (next.length === 0) ends.push(id);
		queue.push(...next);
	}
	return ends;
};

export const canvasEdges = (definition: WorkflowDefinition): CanvasEdge[] =>
	Object.entries(definition.steps).flatMap(([id, step]) => {
		const known = (to: string) => definition.steps[to] !== undefined;
		return [
			...stepEdges(step)
				.filter(([, to]) => known(to))
				.map(([port, to]) => ({
					id: `${id}:${port}`,
					from: id,
					to,
					port,
					kind: "port" as const,
				})),
			...(step.type === "repeat" && known(step.with.body)
				? [
						{
							id: `${id}:body`,
							from: id,
							to: step.with.body,
							port: "body",
							kind: "body" as const,
						},
						...bodyEnds(definition, id).map((end) => ({
							id: `${end}:again:${id}`,
							from: end,
							to: id,
							port: "again",
							kind: "again" as const,
						})),
					]
				: []),
		];
	});

// The top left corner of each step.
export const layoutSteps = (
	definition: WorkflowDefinition,
): Map<string, StepPosition> => {
	const graph = new Graph();
	graph.setGraph({ rankdir: "TB", nodesep: 48, ranksep: 56 });
	graph.setDefaultEdgeLabel(() => ({}));
	for (const id of Object.keys(definition.steps)) {
		graph.setNode(id, { width: NODE_WIDTH, height: NODE_HEIGHT });
	}
	// Back to a repeat is not a rank down, so it does not shape the layout.
	for (const edge of canvasEdges(definition)) {
		if (edge.kind !== "again") graph.setEdge(edge.from, edge.to);
	}
	layout(graph);
	return new Map(
		Object.entries(definition.steps).map(([id, step]) => {
			if (step.at !== undefined) return [id, step.at];
			const node = graph.node(id);
			return [
				id,
				{
					x: Math.round(node.x - NODE_WIDTH / 2),
					y: Math.round(node.y - NODE_HEIGHT / 2),
				},
			];
		}),
	);
};
