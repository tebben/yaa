import {
	badgesByBranch,
	type RequestBadge,
} from "@yaa/contracts/change-requests";
import type { Project } from "@yaa/contracts/projects";
import type { Disposable } from "@yaa/contracts/protocol";
import { SvelteMap } from "svelte/reactivity";
import type { CoreConnection } from "../core-connection.ts";
import { createConnectorAccess } from "../plugins/index.ts";

// A merged request the user may want to finish the worktree for.
export type MergedOffer = {
	project: string;
	worktree: string;
	branch: string;
	number: number;
	title: string;
};

type RequestsOptions = {
	core: CoreConnection;
	projectOf(worktree: string): Project | undefined;
};

// What the app knows of its worktrees' change requests
// (docs/spec/06-git-review-pr.md): the badge of each worktree in the left
// menu, read from core's shared cache at background priority, so the
// request of a worktree nobody looks at is polled slowly; and the offer to
// finish a worktree once its request is merged.
export const createRequests = ({ core, projectOf }: RequestsOptions) => {
	const access = createConnectorAccess({
		core,
		track: (disposable) => disposable,
	});
	const badges = new SvelteMap<string, ReadonlyMap<string, RequestBadge>>();
	const watching = new Map<string, Disposable>();
	let offers = $state.raw<readonly MergedOffer[]>([]);

	core.client.subscribe("connectors.requestMerged", (merged) => {
		const owner = projectOf(merged.worktree);
		const branch = owner?.worktrees.find(
			({ id }) => id === merged.worktree,
		)?.branch;
		if (owner === undefined || branch === undefined) return;
		offers = [
			...offers.filter(({ worktree }) => worktree !== merged.worktree),
			{ project: owner.id, branch, ...merged },
		];
	});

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
		badgeOf: (project: string, branch: string) =>
			badges.get(project)?.get(branch),
		// The offer shown now: the latest one, for a worktree still listed.
		get offer(): MergedOffer | undefined {
			return offers.findLast(
				({ worktree }) => projectOf(worktree) !== undefined,
			);
		},
		dismiss(worktree: string) {
			offers = offers.filter((offer) => offer.worktree !== worktree);
		},
	};
};

export type RequestsController = ReturnType<typeof createRequests>;
