import type { Disposable } from "@yaa/contracts/protocol";
import type { SceneSurfaces } from "@yaa/plugin-api/ui";
import type { DockGroup } from "@yaa/ui/dock";
import { untrack } from "svelte";
import type { Attachment } from "svelte/attachments";

// The floor scenes stand on: the top of the window's footer, attached with
// `attach`. It is read again after each layout that resizes the window or
// the footer, the only ways it moves, once the new layout is in place.
export const createFloor = () => {
	let top = $state(window.innerHeight);
	const attach: Attachment<HTMLElement> = (footer) => {
		const observer = new ResizeObserver(() => {
			top = footer.getBoundingClientRect().top;
		});
		observer.observe(document.documentElement);
		observer.observe(footer);
		return () => observer.disconnect();
	};
	return {
		attach,
		get top() {
			return top;
		},
	};
};

// What scenes stand on: the groups of the grid on screen, each with the kind
// of its panel in front, and the floor. Both are measured after layout, so
// a change shows here before it is painted.
export const watchSurfaces =
	(groups: () => readonly DockGroup[], floor: () => number) =>
	(listener: (surfaces: SceneSurfaces) => void): Disposable => {
		const stop = $effect.root(() => {
			$effect(() => {
				const surfaces: SceneSurfaces = {
					panels: groups().map(
						({ rect: { left, top, width, height }, kind }) => ({
							left,
							top,
							width,
							height,
							kind,
						}),
					),
					floor: floor(),
				};
				// What the scene reads while it takes them is its own.
				untrack(() => listener(surfaces));
			});
		});
		return { dispose: stop };
	};
