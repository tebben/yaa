import type { DatabaseSync } from "node:sqlite";
import type { UsageGroup, UsageTokens } from "@yaa/contracts/usage-protocol";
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
		owner(worktree) {
			const found = selectOwner.get(worktree);
			if (found === undefined) return undefined;
			const { project_id, branch, path } = ownerRow.parse(found);
			return { project: project_id, branch, path: path ?? undefined };
		},
	};
};
