import { fuzzyMatch } from "@yaa/commands/fuzzy-match";
import type { View } from "@yaa/contracts/views";
import type { DockDirection, PanelKind } from "@yaa/ui/dock";
import type { PaletteItem, PaletteSource } from "../palette/index.ts";
import { kindsOf } from "./view-list.ts";

type PanelPickerOptions = {
	label: string;
	placeholder: string;
	kinds: ReadonlyMap<string, PanelKind>;
	views: readonly View[];
	// The panels of the view on screen.
	open: readonly string[];
	accept(kind: string): void;
	// For a picker that adds beside a panel: shows where the picked panel
	// would go, and which side that is changes by key.
	preview?: {
		show(title: string, side: DockDirection): void;
		end(): void;
		side: DockDirection;
	};
};

// Where a panel is already: in the view on screen, or in other views by
// number and name.
const whereabouts = (
	kind: string,
	views: readonly View[],
	open: readonly string[],
) => {
	if (open.includes(kind)) return views.length > 0 ? "in this view" : "open";
	const found = views.flatMap((view, position) =>
		kindsOf(view).includes(kind) ? [`${position + 1} ${view.name}`] : [],
	);
	return found.length > 0 ? `in ${found.join(", ")}` : undefined;
};

// The panels to pick from, as a step of the palette: one flat list, kept
// together by category.
export const panelPicker = ({
	label,
	placeholder,
	kinds,
	views,
	open,
	accept,
	preview,
}: PanelPickerOptions): PaletteSource => {
	const categories = [...kinds.values()].map(({ category }) => category);
	const listed = [...kinds].sort(
		([, one], [, other]) =>
			categories.indexOf(one.category) - categories.indexOf(other.category),
	);
	let side = preview?.side ?? "right";
	let selected: PaletteItem | undefined;
	const showSelected = () => {
		const kind = selected && kinds.get(selected.id);
		if (preview === undefined) return;
		if (selected === undefined || kind === undefined) preview.end();
		else if (open.includes(selected.id)) preview.end();
		else preview.show(kind.title, side);
	};
	return {
		label,
		placeholder,
		items: (query) =>
			fuzzyMatch(
				query,
				listed,
				([, { category, title }]) => `${category} ${title}`,
			).map(([id, { category, title }]): PaletteItem => {
				const where = whereabouts(id, views, open);
				return {
					id,
					label: title,
					detail: where === undefined ? category : `${category} · ${where}`,
				};
			}),
		empty: () => "No matching panels",
		accept: ({ id }) => accept(id),
		...(preview === undefined
			? {}
			: {
					preview: {
						show(item) {
							selected = item;
							showSelected();
						},
						end: preview.end,
					},
					turn(next: DockDirection) {
						side = next;
						showSelected();
					},
				}),
	};
};
