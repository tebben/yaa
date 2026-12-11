import type { Disposable } from "@yaa/contracts/protocol";
import type { SceneSurfaces } from "@yaa/plugin-api/ui";

// What scenes stand on: the groups of the grid on screen, and the floor at
// the footer's top, which is the window's one <footer>.
export const watchSurfaces =
	(panels: () => readonly DOMRect[]) =>
	(listener: (surfaces: SceneSurfaces) => void): Disposable => {
		const floor = () =>
			document.querySelector("footer")?.getBoundingClientRect().top ??
			window.innerHeight;
		const emit = (rects: readonly DOMRect[]) =>
			listener({
				panels: rects.map(({ left, top, width, height }) => ({
					left,
					top,
					width,
					height,
				})),
				floor: floor(),
			});
		const stop = $effect.root(() => {
			$effect(() => emit(panels()));
		});
		const resized = () => emit(panels());
		window.addEventListener("resize", resized);
		return {
			dispose() {
				window.removeEventListener("resize", resized);
				stop();
			},
		};
	};
