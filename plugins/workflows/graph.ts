import {
	innerStarts,
	stepEdges,
	type WorkflowDefinition,
} from "@yaa/contracts/workflow";

// The read-only graph of a run's workflow (docs/spec/10-workflows.md, The
// Workflows section): steps in layers from the start, left to right, each
// layer's steps one under the other. Back edges cannot happen: loops are
// repeat and forEach steps, whose body hangs under them as a dashed edge,
// as a parallel step's branches do.

export type GraphNode = {
	id: string;
	title: string;
	type: string;
	layer: number;
	row: number;
};

export type GraphEdge = {
	from: string;
	to: string;
	// The port's name where a step has more than one, such as `rejected`.
	label: string | null;
	body: boolean;
};

export type Graph = {
	nodes: GraphNode[];
	edges: GraphEdge[];
	layers: number;
	rows: number;
};

export const workflowGraph = (definition: WorkflowDefinition): Graph => {
	const edges: GraphEdge[] = Object.entries(definition.steps).flatMap(
		([id, step]) => [
			...stepEdges(step).map(([port, to]) => ({
				from: id,
				to,
				label: typeof step.next === "string" ? null : port,
				body: false,
			})),
			...innerStarts(step).map((to) => ({
				from: id,
				to,
				label: null,
				body: true,
			})),
		],
	);
	// The longest way from the start, so each step is right of all before it.
	const layer = new Map<string, number>([[definition.start, 0]]);
	const known = new Set(Object.keys(definition.steps));
	for (let pass = 0; pass < known.size; pass += 1) {
		let moved = false;
		for (const { from, to } of edges) {
			const at = layer.get(from);
			if (at === undefined || !known.has(to)) continue;
			if ((layer.get(to) ?? -1) < at + 1) {
				layer.set(to, at + 1);
				moved = true;
			}
		}
		if (!moved) break;
	}
	const rows = new Map<number, number>();
	const nodes: GraphNode[] = Object.entries(definition.steps).map(
		([id, step]) => {
			const at = layer.get(id) ?? 0;
			const row = rows.get(at) ?? 0;
			rows.set(at, row + 1);
			return { id, title: step.title ?? id, type: step.type, layer: at, row };
		},
	);
	return {
		nodes,
		edges: edges.filter(({ to }) => known.has(to)),
		layers: Math.max(0, ...nodes.map(({ layer: at }) => at)) + 1,
		rows: Math.max(1, ...rows.values()),
	};
};
