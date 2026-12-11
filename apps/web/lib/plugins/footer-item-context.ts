import type { PluginConnector } from "@yaa/contracts/plugin-manifest";
import type { FooterItemContext } from "@yaa/plugin-api/ui";
import type { CoreConnection } from "../core-connection.ts";
import { createTracking } from "./plugin-backend.ts";
import { createSubscriptionLimits } from "./subscription-limits.ts";
import { createViewConnectors } from "./view-connectors.ts";
import { createWorktreeUsage } from "./worktree-usage.ts";

type FooterItemContextOptions = Pick<
	FooterItemContext,
	"worktree" | "project" | "providers" | "showPanel"
> & {
	core: CoreConnection;
	connectors: () => Promise<readonly PluginConnector[]>;
};

// The context of one footer item. `dispose` undoes everything the item
// registered through it.
export const createFooterItemContext = ({
	core,
	connectors,
	worktree,
	project,
	providers,
	showPanel,
}: FooterItemContextOptions): {
	context: FooterItemContext;
	dispose(): void;
} => {
	const { track, dispose } = createTracking();
	const context: FooterItemContext = {
		worktree,
		project,
		providers,
		showPanel,
		usage: createWorktreeUsage({ core, worktree: worktree.id, track }),
		quota: createSubscriptionLimits({ core, worktree: worktree.id, track }),
		connectors: createViewConnectors({ core, connectors, track }),
	};
	return { context, dispose };
};
