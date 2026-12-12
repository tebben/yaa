import type { Disposable } from "@yaa/contracts/protocol";
import type { SceneSurfaces } from "@yaa/plugin-api/ui";
import type { DockGroup } from "@yaa/ui/dock";

// What scenes stand on: the groups of the grid on screen, each with the kind
// of its panel in front, and the floor at the footer's top, which is the
// window's one <footer>.
export const watchSurfaces =
	(groups: () => readonly DockGroup[]) =>
	(listener: (surfaces: SceneSurfaces) => void): Disposable => {
		const floor = () =>
			document.querySelector("footer")?.getBoundingClientRect().top ??
			window.innerHeight;
		const emit = (shown: readonly DockGroup[]) =>
			listener({
				panels: shown.map(({ rect: { left, top, width, height }, kind }) => ({
					left,
					top,
					width,
					height,
					kind,
				})),
				floor: floor(),
			});
		const stop = $effect.root(() => {
			$effect(() => emit(groups()));
		});
		const resized = () => emit(groups());
		window.addEventListener("resize", resized);
		return {
			dispose() {
				window.removeEventListener("resize", resized);
				stop();
			},
		};
	};
