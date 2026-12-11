import type { SceneContext, SceneProps } from "@yaa/plugin-api/ui";
import type { MountedView } from "../mounted-view.ts";

export type MountedScene = MountedView<SceneContext, SceneProps>;

export type OpenScene = MountedScene & { id: string };

type ScenesOptions = {
	mount(id: string, close: () => void): MountedScene;
};

// The scenes open over the window, each at most once, until closed
// (docs/decisions/0123-yap-and-scenes.md). They stay open across worktrees
// and sections, and none is open at start.
export const createScenes = ({ mount }: ScenesOptions) => {
	let open = $state.raw<readonly OpenScene[]>([]);

	const close = (id: string) => {
		const closing = open.find((scene) => scene.id === id);
		if (closing === undefined) return;
		open = open.filter((scene) => scene !== closing);
		closing.dispose();
	};

	return {
		get open(): readonly OpenScene[] {
			return open;
		},
		isOpen: (id: string) => open.some((scene) => scene.id === id),
		show(id: string) {
			if (open.some((scene) => scene.id === id)) return;
			// Bound to this opening, so a closed scene cannot close the next.
			let opened: OpenScene | undefined;
			const mounted = mount(id, () => {
				if (opened !== undefined && open.includes(opened)) close(id);
			});
			// Forward the reactive `state` getter rather than spreading it.
			opened = {
				id,
				get state() {
					return mounted.state;
				},
				reportRenderError: mounted.reportRenderError,
				dispose: mounted.dispose,
			};
			open = [...open, opened];
		},
		close,
	};
};

export type ScenesController = ReturnType<typeof createScenes>;
