import {
	badgesByBranch,
	type RequestBadge,
	worktreeBadge,
} from "@yaa/contracts/change-requests";
import type { Project, Worktree } from "@yaa/contracts/projects";
import type { Disposable } from "@yaa/contracts/protocol";
import { SvelteMap } from "svelte/reactivity";
import type { CoreConnection } from "../core-connection.ts";
import { createConnectorAccess } from "../plugins/index.ts";

type RequestsOptions = {
	core: CoreConnection;
};

// The badge of each worktree's change request in the left menu
// (docs/spec/06-git-review-pr.md), read from core's shared cache at
// background priority, so the request of a worktree nobody looks at is
// polled slowly; else the request core kept with the worktree.
export const createRequests = ({ core }: RequestsOptions) => {
	const access = createConnectorAccess({
		core,
		track: (disposable) => disposable,
	});
	const badges = new SvelteMap<string, ReadonlyMap<string, RequestBadge>>();
	const watching = new Map<string, Disposable>();

	return {
		// Watches the requests of each listed project, and stops for one that
		// is gone. A project the connector cannot read has no badges; the
		// Connectors settings page says what is wrong with a connector.
		sync(projects: readonly Project[]) {
			const listed = new Set(projects.map(({ id }) => id));
			for (const [id, watch] of watching) {
				if (listed.has(id)) continue;
				watch.dispose();
				watching.delete(id);
				badges.delete(id);
			}
			for (const id of listed) {
				if (watching.has(id)) continue;
				watching.set(
					id,
					access.watchRequests(
						id,
						({ snapshot }) =>
							badges.set(id, badgesByBranch(snapshot.data?.requests ?? [])),
						"background",
					),
				);
			}
		},
		badgeOf: (project: string, worktree: Worktree) =>
			worktreeBadge(badges.get(project) ?? new Map(), worktree),
	};
};

export type RequestsController = ReturnType<typeof createRequests>;
