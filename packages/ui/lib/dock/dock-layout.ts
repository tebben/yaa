import { Orientation } from "dockview-core";
import * as z from "zod";

// The part of dockview's SerializedDockview that the dock uses. A saved
// layout comes back from disk, so it is checked before dockview sees it:
// dockview throws on a layout whose groups name panels it does not list.
// Fields the dock never sets (floating and popout groups, tab groups,
// constraints) are dropped.

const groupView = z.object({
	id: z.string(),
	views: z.array(z.string()),
	activeView: z.string().exactOptional(),
	hideHeader: z.boolean().exactOptional(),
});

type GroupView = z.output<typeof groupView>;
type GridNode = {
	type: "leaf" | "branch";
	data: GroupView | GridNode[];
	size?: number;
	visible?: boolean;
};

const nodeFields = {
	size: z.number().exactOptional(),
	visible: z.boolean().exactOptional(),
};
const gridNode: z.ZodType<GridNode> = z.lazy(() =>
	z.discriminatedUnion("type", [
		z.object({ type: z.literal("leaf"), data: groupView, ...nodeFields }),
		z.object({
			type: z.literal("branch"),
			data: z.array(gridNode),
			...nodeFields,
		}),
	]),
);

const panelState = z.object({
	id: z.string(),
	contentComponent: z.string().exactOptional(),
	title: z.string().exactOptional(),
});

const views = (node: GridNode): string[] =>
	Array.isArray(node.data) ? node.data.flatMap(views) : node.data.views;

const dockLayout = z
	.object({
		grid: z.object({
			root: gridNode,
			width: z.number(),
			height: z.number(),
			orientation: z.enum(Orientation),
		}),
		panels: z.record(z.string(), panelState),
		activeGroup: z.string().exactOptional(),
		// The panels the user folded to their header; the dock's own field,
		// which dockview ignores.
		folded: z.array(z.string()).exactOptional(),
	})
	.refine(
		(layout) => views(layout.grid.root).every((id) => id in layout.panels),
		"A group lists a panel the layout does not have",
	);

export type DockLayout = z.output<typeof dockLayout>;

const json = (text: string): unknown => {
	try {
		return JSON.parse(text);
	} catch {
		return undefined;
	}
};

// The saved text as a layout dockview can restore, or undefined when it is
// not one: not JSON, or from a dockview whose format changed. dockview's own
// type is checked where the dock restores it, so an upgrade that changes the
// format fails the typecheck.
export const parseDockLayout = (text: string): DockLayout | undefined =>
	dockLayout.safeParse(json(text)).data;

// The kinds of a saved layout's panels, which are their ids; undefined when
// the text is not a layout.
export const layoutKinds = (text: string): string[] | undefined => {
	const layout = parseDockLayout(text);
	return layout && Object.keys(layout.panels);
};

// A layout described as columns of panels, left to right, each from the top
// down. A column's width and a panel's height are shares of their siblings'.
export type DockColumn = {
	width: number;
	panels: readonly { kind: string; height: number }[];
};

// The grid's size the shares are laid out in; dockview scales it to the
// window.
const NOMINAL = 1000;

const shares = <T>(items: readonly T[], share: (item: T) => number) => {
	const total = items.reduce((sum, item) => sum + share(item), 0);
	return items.map((item) => ({ item, size: (share(item) / total) * NOMINAL }));
};

// The columns as a layout the dock restores; `title` names a panel's tab.
export const columnsLayout = (
	columns: readonly DockColumn[],
	title: (kind: string) => string,
): DockLayout => {
	const leaf = (kind: string, size: number): GridNode => ({
		type: "leaf",
		data: { id: kind, views: [kind], activeView: kind },
		size,
	});
	const root = shares(columns, ({ width }) => width).map(
		({ item: { panels }, size }): GridNode => {
			const [only] = panels;
			if (panels.length === 1 && only) return leaf(only.kind, size);
			return {
				type: "branch",
				data: shares(panels, ({ height }) => height).map((panel) =>
					leaf(panel.item.kind, panel.size),
				),
				size,
			};
		},
	);
	return {
		grid: {
			root: { type: "branch", data: root, size: NOMINAL },
			width: NOMINAL,
			height: NOMINAL,
			orientation: Orientation.HORIZONTAL,
		},
		panels: Object.fromEntries(
			columns
				.flatMap(({ panels }) => panels)
				.map(({ kind }) => [
					kind,
					{ id: kind, contentComponent: kind, title: title(kind) },
				]),
		),
	};
};
