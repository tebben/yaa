import type { OverlayContext } from "@yaa/plugin-api/ui";
import { createViewContext, type ViewContextOptions } from "./view-context.ts";

type OverlayContextOptions = ViewContextOptions & { close(): void };

// The context of one open overlay. `dispose` undoes everything the overlay
// registered through it.
export const createOverlayContext = ({
	close,
	...view
}: OverlayContextOptions): { context: OverlayContext; dispose(): void } => {
	const { context, dispose } = createViewContext(view);
	return { context: { ...context, close }, dispose };
};
