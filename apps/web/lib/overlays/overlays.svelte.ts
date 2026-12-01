import type { OverlayContext, OverlayProps } from "@yaa/plugin-api/ui";
import type { Component } from "svelte";

export type MountedOverlayState =
	| { status: "loading"; version: number; title: string }
	| {
			status: "ready";
			version: number;
			title: string;
			context: OverlayContext;
			component: Component<OverlayProps>;
	  }
	| { status: "error"; version: number; title: string; message: string };

// One overlay as it opens: reactive state for what the host draws, render
// error reporting, and what to dispose when it closes.
export type MountedOverlay = {
	readonly state: MountedOverlayState;
	reportRenderError(error: unknown): void;
	dispose(): void;
};

export type OpenOverlay = MountedOverlay & { id: string; worktree: string };

type OverlaysOptions = {
	// The worktree whose grid is on screen, if one is.
	onScreen(): string | undefined;
	mount(id: string, worktree: string, close: () => void): MountedOverlay;
};

// The overlay open over the window, one at a time
// (docs/spec/03-plugins.md). Closing it gives focus back to where it was.
export const createOverlays = ({ onScreen, mount }: OverlaysOptions) => {
	let open = $state.raw<OpenOverlay>();
	let returnFocus: HTMLElement | undefined;

	const close = () => {
		const closing = open;
		if (closing === undefined) return;
		open = undefined;
		closing.dispose();
		returnFocus?.focus();
		returnFocus = undefined;
	};

	return {
		get open(): OpenOverlay | undefined {
			return open;
		},
		onScreen,
		show(id: string) {
			const worktree = onScreen();
			if (worktree === undefined || open?.id === id) return;
			close();
			const active = document.activeElement;
			returnFocus = active instanceof HTMLElement ? active : undefined;
			// Bound to this opening, so a closed overlay cannot close the next.
			let opened: OpenOverlay | undefined;
			const mounted = mount(id, worktree, () => {
				if (open === opened) close();
			});
			// Forward the reactive `state` getter rather than spreading it, which
			// would snapshot the initial loading state.
			opened = {
				id,
				worktree,
				get state() {
					return mounted.state;
				},
				reportRenderError: mounted.reportRenderError,
				dispose: mounted.dispose,
			};
			open = opened;
		},
		close,
		// Closes an overlay whose worktree's grid left the screen.
		closeIfLeft() {
			if (open !== undefined && open.worktree !== onScreen()) close();
		},
	};
};

export type OverlaysController = ReturnType<typeof createOverlays>;
