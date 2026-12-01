import type { DatabaseSync } from "node:sqlite";
import type {
	ProjectWorktreeUsage,
	UsageGroup,
	UsageTokens,
} from "@yaa/contracts/usage-protocol";
import * as z from "zod";

// One turn, or stretch of an agent's own work, as the usage table keeps it.
// Times are in epoch milliseconds and `agentTime` in milliseconds.
export type UsageRow = {
	endedAt: number;
	project: string;
	worktree: string;
	branch: string;
	chat: string;
	provider: string;
	model: string | undefined;
	tokens: UsageTokens | undefined;
	agentTime: number;
};

// Where a worktree's usage is filed, one removed since included.
export type UsageOwner = {
	project: string;
	// The branch yaa made or removed it with.
	branch: string;
	// Its folder; undefined once it is removed.
	path: string | undefined;
};

export type UsageStore = {
	add(row: UsageRow): void;
	// A worktree's usage by provider and model, the most agent time first.
	worktree(id: string): UsageGroup[];
	// A project's usage by worktree, the latest turn first, of the turns that
	// ended at or after `since`; all of them when it is null.
	project(project: string, since: number | null): ProjectWorktreeUsage[];
	// Undefined for a worktree yaa never listed.
	owner(worktree: string): UsageOwner | undefined;
};

const groupRow = z
	.object({
		provider: z.string(),
		model: z.string().nullable(),
		agent_time: z.number(),
		input: z.number().nullable(),
		cached: z.number().nullable(),
		output: z.number().nullable(),
	})
	.transform(({ agent_time, input, cached, output, ...group }) => ({
		...group,
		agentTime: agent_time,
		// A row has all three or none.
		tokens:
			input === null
				? null
				: { input, cached: cached ?? 0, output: output ?? 0 },
	}));

const lastTurnRow = z.object({
	worktree_id: z.string(),
	branch: z.string(),
	removed: z.number(),
	last_ended: z.number(),
});

const groupOwnerRow = z.object({ worktree_id: z.string() });

const ownerRow = z.object({
	project_id: z.string(),
	branch: z.string(),
	path: z.string().nullable(),
});

export const createUsageStore = (db: DatabaseSync): UsageStore => {
	const insert = db.prepare(
		`INSERT INTO usage (ended_at, project_id, worktree_id, branch, chat_id,
			provider, model, input_tokens, cached_tokens, output_tokens,
			agent_time)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
	);
	// `sum` passes over the rows without tokens, and is null when none has any.
	const selectGroups = db.prepare(
		`SELECT provider, model, sum(agent_time) AS agent_time,
			sum(input_tokens) AS input, sum(cached_tokens) AS cached,
			sum(output_tokens) AS output
		FROM usage WHERE worktree_id = ?
		GROUP BY provider, model
		ORDER BY agent_time DESC, provider, model`,
	);
	// `branch` is the latest turn's: SQLite takes a bare column from the row
	// that max() picks. A worktree is removed when the list no longer has it.
	const selectLastTurns = db.prepare(
		`SELECT worktree_id, branch, max(ended_at) AS last_ended,
			worktree_id NOT IN (SELECT id FROM worktrees) AS removed
		FROM usage WHERE project_id = ?1 AND (?2 IS NULL OR ended_at >= ?2)
		GROUP BY worktree_id
		ORDER BY last_ended DESC`,
	);
	const selectProjectGroups = db.prepare(
		`SELECT worktree_id, provider, model, sum(agent_time) AS agent_time,
			sum(input_tokens) AS input, sum(cached_tokens) AS cached,
			sum(output_tokens) AS output
		FROM usage WHERE project_id = ?1 AND (?2 IS NULL OR ended_at >= ?2)
		GROUP BY worktree_id, provider, model
		ORDER BY agent_time DESC, provider, model`,
	);
	const selectOwner = db.prepare(
		`SELECT project_id, branch, path FROM worktrees WHERE id = ?1
		UNION ALL
		SELECT project_id, branch, NULL FROM removed_worktrees WHERE id = ?1`,
	);
	return {
		add({ tokens, ...row }) {
			insert.run(
				row.endedAt,
				row.project,
				row.worktree,
				row.branch,
				row.chat,
				row.provider,
				row.model ?? null,
				tokens?.input ?? null,
				tokens?.cached ?? null,
				tokens?.output ?? null,
				row.agentTime,
			);
		},
		worktree(id) {
			return selectGroups.all(id).map((raw) => groupRow.parse(raw));
		},
		project(project, since) {
			// Each group row says its worktree; a group's own fields leave that out.
			const groups = selectProjectGroups.all(project, since).map((raw) => ({
				worktree: groupOwnerRow.parse(raw).worktree_id,
				group: groupRow.parse(raw),
			}));
			return selectLastTurns.all(project, since).map((raw) => {
				const { worktree_id, branch, removed, last_ended } =
					lastTurnRow.parse(raw);
				return {
					worktree: worktree_id,
					branch,
					removed: removed !== 0,
					lastEnded: last_ended,
					groups: groups
						.filter((found) => found.worktree === worktree_id)
						.map(({ group }) => group),
				};
			});
		},
		owner(worktree) {
			const found = selectOwner.get(worktree);
			if (found === undefined) return undefined;
			const { project_id, branch, path } = ownerRow.parse(found);
			return { project: project_id, branch, path: path ?? undefined };
		},
	};
};
