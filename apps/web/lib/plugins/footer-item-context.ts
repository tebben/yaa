import type { FooterItemContext } from "@yaa/plugin-api/ui";
import type { CoreConnection } from "../core-connection.ts";
import { createTracking } from "./plugin-backend.ts";
import { createWorktreeUsage } from "./worktree-usage.ts";

type FooterItemContextOptions = Pick<
	FooterItemContext,
	"worktree" | "providers"
> & { core: CoreConnection };

// The context of one footer item. `dispose` undoes everything the item
// registered through it.
export const createFooterItemContext = ({
	core,
	worktree,
	providers,
}: FooterItemContextOptions): {
	context: FooterItemContext;
	dispose(): void;
} => {
	const { track, dispose } = createTracking();
	const context: FooterItemContext = {
		worktree,
		providers,
		usage: createWorktreeUsage({ core, worktree: worktree.id, track }),
	};
	return { context, dispose };
};
