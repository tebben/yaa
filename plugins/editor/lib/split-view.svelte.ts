import type { Extension } from "@codemirror/state";
import type { PanelContext } from "@yaa/plugin-api/ui";
import { createFileView } from "./file-view.svelte.ts";
import type { TextDoc } from "./text-doc.svelte.ts";

// The panel's second editor, beside the first: it shows the file of one of
// the open tabs and keeps showing it while the tabs change, so two files, or
// two places in one, are on screen together. `text` is the file's text once it
// is loaded, `load` asks for it, and `extra` is what the editor has beside
// what every editor has.
export const createSplitView = ({
	panel,
	text,
	load,
	save,
	extra,
	changed,
}: {
	panel: PanelContext;
	text(path: string): TextDoc | undefined;
	load(path: string): void;
	save(path: string): void;
	extra(): Extension;
	// The file shown changed, or none is shown any more.
	changed(path: string | undefined): void;
}) => {
	let path = $state<string>();
	const view = createFileView(
		{
			save() {
				if (path !== undefined) save(path);
			},
			run: (command: string) => panel.commands.run(command),
		},
		panel,
		extra,
	);
	$effect(() => {
		view.display(path, path === undefined ? undefined : text(path));
	});

	const show = (next: string, focus: boolean) => {
		path = next;
		load(next);
		view.goTo(next, { focus });
	};

	return {
		view,
		// The file beside the tabs' one, if the panel is split.
		get path() {
			return path;
		},
		// Whether typing goes to this side.
		get focused() {
			return view.view?.hasFocus === true;
		},
		// Shows what was beside the tabs when the panel was last open.
		restore(kept: string) {
			show(kept, false);
		},
		open(next: string) {
			show(next, true);
			changed(next);
		},
		close() {
			if (path === undefined) return;
			view.forget(path);
			path = undefined;
			changed(undefined);
		},
	};
};

export type SplitView = ReturnType<typeof createSplitView>;
