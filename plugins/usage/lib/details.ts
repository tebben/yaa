import type { RequestBadge } from "@yaa/contracts/change-requests";
import type { ProjectWorktreeUsage } from "@yaa/contracts/usage-protocol";
import {
	cacheHit,
	figuresOf,
	totalUsage,
	type UsageFigures,
} from "./figures.ts";
import {
	heaviestFirst,
	type ModelFigures,
	type WorktreeOverviewRow,
} from "./overview.ts";

// What a worktree's details modal shows of its usage in the range
// (docs/decisions/0105-worktree-details-modal.md).
export type WorktreeDetails = {
	total: UsageFigures;
	models: ModelFigures[];
	// Models that have tokens and no price.
	unpriced: number;
	turns: number;
	chats: number;
	// In milliseconds.
	longestTurn: number;
	firstStarted: number;
	lastEnded: number;
	// Of the input, as a share from 0 to 1.
	cacheHit: number | undefined;
	costPerTurn: number | null;
	timePerTurn: number | null;
	// The model with the most cost, and its share of it.
	topModel: { model: ModelFigures; share: number } | undefined;
};

export const worktreeDetails = (
	entry: ProjectWorktreeUsage,
): WorktreeDetails => {
	const models = entry.groups
		.map((group) => ({
			provider: group.provider,
			model: group.model,
			...figuresOf(group),
		}))
		.sort(heaviestFirst);
	const total = totalUsage(models);
	const top = models[0];
	return {
		total,
		models,
		unpriced: models.filter(({ unpriced }) => unpriced).length,
		turns: entry.turns,
		chats: entry.chats,
		longestTurn: entry.longestTurn,
		firstStarted: entry.firstStarted,
		lastEnded: entry.lastEnded,
		cacheHit: total.tokens === null ? undefined : cacheHit(total.tokens),
		costPerTurn:
			total.cost === null || entry.turns === 0
				? null
				: total.cost / entry.turns,
		timePerTurn: entry.turns === 0 ? null : total.agentTime / entry.turns,
		topModel:
			top === undefined || top.cost === null || !total.cost
				? undefined
				: { model: top, share: top.cost / total.cost },
	};
};

// What the details modal gets: the row, its change request, its usage in the
// range, if it has any, and how a provider is named.
export type DetailsView = {
	row: WorktreeOverviewRow;
	request: RequestBadge | undefined;
	usage: WorktreeDetails | undefined;
	providerTitle: (provider: string) => string;
};
