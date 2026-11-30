import type { PaletteItem, PaletteSource } from "../palette/index.ts";
import { NEW_VIEW_NAME, presets } from "./view-list.ts";
import type { ViewsController } from "./views.svelte.ts";

type ViewActionsOptions = {
	views: ViewsController;
	// Opens the palette on a list to pick from.
	pick(source: PaletteSource): void;
};

const EMPTY = "empty";

// What a user does with a worktree's views, from the header's menu and from
// commands: the steps that ask for a name or a preset open in the palette.
export const createViewActions = ({ views, pick }: ViewActionsOptions) => ({
	create(worktree: string) {
		pick({
			label: "New view",
			placeholder: "Name the new view, or pick how it starts",
			items: (typed) => {
				const name = typed.trim();
				const named: Pick<PaletteItem, "detail"> =
					name === "" ? {} : { detail: name };
				return [
					{ id: EMPTY, label: "Empty view", ...named },
					...presets.map(({ id, title }) => ({
						id,
						label: `From preset: ${title}`,
						...named,
					})),
				];
			},
			empty: () => "",
			accept: ({ id }, typed) => {
				const preset = presets.find((preset) => preset.id === id);
				views.create(
					worktree,
					typed.trim() || (preset?.title ?? NEW_VIEW_NAME),
					preset?.id ?? null,
				);
			},
		});
	},
	rename(worktree: string, id: string) {
		const view = views.of(worktree).find((view) => view.id === id);
		if (view === undefined) return;
		pick({
			label: "Rename view",
			placeholder: `A new name for ${view.name}`,
			items: (typed) =>
				typed.trim() === ""
					? []
					: [{ id: "rename", label: `Rename to ${typed.trim()}` }],
			empty: () => "Type a name",
			accept: (_, typed) => views.rename(worktree, id, typed.trim()),
		});
	},
	show: views.show,
	move: views.move,
	duplicate: views.duplicate,
	reset: views.reset,
	remove: views.remove,
});

export type ViewActions = ReturnType<typeof createViewActions>;
