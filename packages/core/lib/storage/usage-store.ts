import type { DatabaseSync } from "node:sqlite";
import { worktreeRequest } from "@yaa/contracts/projects";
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
	// Whether a prompt started it, and not the agent on its own.
	turn: boolean;
};

// Where a worktree's usage is filed, one removed since included.
export type UsageOwner = {
	project: string;
	// The branch yaa made or removed it with.
	branch: string;
	// Its folder; undefined once it is removed.
	path: string | undefined;
};

// What the store sums up, before cost is worked out when a request reads it.
export type StoredGroup = Omit<UsageGroup, "cost">;
export type StoredWorktreeUsage = Omit<ProjectWorktreeUsage, "groups"> & {
	groups: StoredGroup[];
};

export type UsageStore = {
	add(row: UsageRow): void;
	// A worktree's usage by provider and model, the most agent time first.
	worktree(id: string): StoredGroup[];
	// A project's usage by worktree, the latest turn first, of the turns that
	// ended at or after `since`; all of them when it is null.
	project(project: string, since: number | null): StoredWorktreeUsage[];
	// Undefined for a worktree yaa never listed.
	owner(worktree: string): UsageOwner | undefined;
	// What the chats used in turns that ended from `since` up to `until`
	// (to now when null), such as a workflow run's.
	chats(
		chats: readonly string[],
		since: number,
		until: number | null,
	): { inputTokens: number; outputTokens: number; agentMs: number };
};

const chatsRow = z.object({
	input: z.number(),
	output: z.number(),
	agent_time: z.number(),
});

const groupRow = z
	.object({
		provider: z.string(),
		model: z.string().nullable(),
		agent_time: z.number(),
		input: z.number().nullable(),
		output: z.number().nullable(),
		reasoning: z.number().nullable(),
		cache_read: z.number().nullable(),
		cache_write: z.number().nullable(),
	})
	.transform(
		({
			agent_time,
			input,
			output,
			reasoning,
			cache_read,
			cache_write,
			...group
		}) => ({
			...group,
			agentTime: agent_time,
			// A row has its tokens or none; the reasoning is null when no row
			// told it apart, and rows from before the cache writes had none.
			tokens:
				input === null
					? null
					: {
							input,
							output: output ?? 0,
							reasoning,
							cacheRead: cache_read ?? 0,
							cacheWrite: cache_write ?? 0,
						},
		}),
	);

const lastTurnRow = z.object({
	worktree_id: z.string(),
	branch: z.string(),
	removed: z.number(),
	request: z.string().nullable(),
	last_ended: z.number(),
	first_started: z.number(),
	turns: z.number(),
	longest_turn: z.number(),
	chats: z.number(),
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
			provider, model, input_tokens, output_tokens, reasoning_tokens,
			cache_read_tokens, cache_write_tokens, agent_time, turn)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
	);
	// `sum` passes over the rows without tokens, and is null when none has any.
	const selectGroups = db.prepare(
		`SELECT provider, model, sum(agent_time) AS agent_time,
			sum(input_tokens) AS input, sum(output_tokens) AS output,
			sum(reasoning_tokens) AS reasoning,
			sum(cache_read_tokens) AS cache_read,
			sum(cache_write_tokens) AS cache_write
		FROM usage WHERE worktree_id = ?
		GROUP BY provider, model
		ORDER BY agent_time DESC, provider, model`,
	);
	// `branch` is the latest turn's: SQLite takes a bare column from the row
	// that max() picks. A worktree is removed when the list no longer has it.
	const selectLastTurns = db.prepare(
		`SELECT worktree_id, branch, max(ended_at) AS last_ended,
			min(ended_at - agent_time) AS first_started,
			sum(turn) AS turns,
			coalesce(max(CASE WHEN turn = 1 THEN agent_time END), 0)
				AS longest_turn,
			count(DISTINCT chat_id) AS chats,
			worktree_id NOT IN (SELECT id FROM worktrees) AS removed,
			coalesce(
				(SELECT request FROM worktrees WHERE id = worktree_id),
				(SELECT request FROM removed_worktrees WHERE id = worktree_id)
			) AS request
		FROM usage WHERE project_id = ?1 AND (?2 IS NULL OR ended_at >= ?2)
		GROUP BY worktree_id
		ORDER BY last_ended DESC`,
	);
	const selectProjectGroups = db.prepare(
		`SELECT worktree_id, provider, model, sum(agent_time) AS agent_time,
			sum(input_tokens) AS input, sum(output_tokens) AS output,
			sum(reasoning_tokens) AS reasoning,
			sum(cache_read_tokens) AS cache_read,
			sum(cache_write_tokens) AS cache_write
		FROM usage WHERE project_id = ?1 AND (?2 IS NULL OR ended_at >= ?2)
		GROUP BY worktree_id, provider, model
		ORDER BY agent_time DESC, provider, model`,
	);
	const selectOwner = db.prepare(
		`SELECT project_id, branch, path FROM worktrees WHERE id = ?1
		UNION ALL
		SELECT project_id, branch, NULL FROM removed_worktrees WHERE id = ?1`,
	);
	const selectChats = db.prepare(
		`SELECT coalesce(sum(input_tokens), 0) AS input,
			coalesce(sum(output_tokens), 0) AS output,
			coalesce(sum(agent_time), 0) AS agent_time
		FROM usage WHERE chat_id IN (SELECT value FROM json_each(?1))
			AND ended_at >= ?2 AND (?3 IS NULL OR ended_at <= ?3)`,
	);
	return {
		chats(chats, since, until) {
			const row = chatsRow.parse(
				selectChats.get(JSON.stringify(chats), since, until),
			);
			return {
				inputTokens: row.input,
				outputTokens: row.output,
				agentMs: row.agent_time,
			};
		},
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
				tokens?.output ?? null,
				tokens?.reasoning ?? null,
				tokens?.cacheRead ?? null,
				tokens?.cacheWrite ?? null,
				row.agentTime,
				row.turn ? 1 : 0,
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
				const last = lastTurnRow.parse(raw);
				return {
					worktree: last.worktree_id,
					branch: last.branch,
					removed: last.removed !== 0,
					request:
						last.request === null
							? null
							: worktreeRequest.parse(JSON.parse(last.request)),
					lastEnded: last.last_ended,
					firstStarted: last.first_started,
					turns: last.turns,
					longestTurn: last.longest_turn,
					chats: last.chats,
					groups: groups
						.filter((found) => found.worktree === last.worktree_id)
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
