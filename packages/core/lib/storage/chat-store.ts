import type { DatabaseSync } from "node:sqlite";
import { type AgentEvent, agentEvent } from "@yaa/contracts/agent-events";
import * as z from "zod";

export type StoredChat = {
	id: string;
	worktree: string;
	provider: string;
	// The agent's own id for the session, which resuming it takes.
	agentSession: string;
};

// Chats and their events, which go with their worktree
// (docs/spec/11-platform-services.md). Each event is checked on its way out,
// as the event log's are.
export type ChatStore = {
	// Every chat, oldest first.
	all(): StoredChat[];
	// A chat's events, in order.
	events(chat: string): AgentEvent[];
	// The chat's latest event of one of `types`, without reading the others.
	last(
		chat: string,
		types: readonly AgentEvent["type"][],
	): AgentEvent | undefined;
	add(chat: StoredChat): void;
	// The chat made active in the worktree, if one was.
	active(worktree: string): string | undefined;
	activate(worktree: string, chat: string): void;
	// The agent's id for the chat's session, once it is another one.
	setAgentSession(chat: string, agentSession: string): void;
	// The chat's next event. A message or thinking chunk that follows one of
	// its kind joins it, so a streamed reply is one row, not one per chunk;
	// `until` keeps when its last chunk came.
	append(chat: string, event: AgentEvent & { at: number }): void;
	// The folders of every stored chat's artifacts.
	artifactFolders(): string[];
};

const chatRow = z.object({
	id: z.string(),
	worktree_id: z.string(),
	provider: z.string(),
	agent_session: z.string(),
});
const eventRow = z.object({ event: z.string() });
const tailRow = z.object({ seq: z.number(), type: z.string() });
const activeRow = z.object({ chat_id: z.string() });
const folderRow = z.object({ folder: z.string() });

const parseEvent = (raw: unknown) =>
	agentEvent.parse(JSON.parse(eventRow.parse(raw).event));

export const createChatStore = (
	db: DatabaseSync,
	now: () => number = Date.now,
): ChatStore => {
	const selectChats = db.prepare(
		"SELECT id, worktree_id, provider, agent_session FROM chats ORDER BY created_at, rowid",
	);
	const selectEvents = db.prepare(
		"SELECT event FROM chat_events WHERE chat_id = ? ORDER BY seq",
	);
	// Walks back from the chat's end, which is where such an event is.
	const selectLast = db.prepare(
		"SELECT event FROM chat_events WHERE chat_id = ? AND event ->> 'type' IN (SELECT value FROM json_each(?)) ORDER BY seq DESC LIMIT 1",
	);
	const selectTail = db.prepare(
		"SELECT seq, event ->> 'type' AS type FROM chat_events WHERE chat_id = ? ORDER BY seq DESC LIMIT 1",
	);
	const joinChunk = db.prepare(
		"UPDATE chat_events SET event = json_set(event, '$.text', (event ->> 'text') || ?, '$.until', ?) WHERE chat_id = ? AND seq = ?",
	);
	const insertChat = db.prepare(
		"INSERT INTO chats (id, worktree_id, provider, agent_session, created_at) VALUES (?, ?, ?, ?, ?)",
	);
	const insertEvent = db.prepare(
		"INSERT INTO chat_events (chat_id, seq, event) VALUES (?, ?, ?)",
	);
	const selectFolders = db.prepare(
		"SELECT event ->> 'folder' AS folder FROM chat_events WHERE event ->> 'type' = 'artifact'",
	);
	const updateSession = db.prepare(
		"UPDATE chats SET agent_session = ? WHERE id = ?",
	);
	const selectActive = db.prepare(
		"SELECT chat_id FROM active_chats WHERE worktree_id = ?",
	);
	const upsertActive = db.prepare(
		`INSERT INTO active_chats (worktree_id, chat_id) VALUES (?, ?)
		ON CONFLICT (worktree_id) DO UPDATE SET chat_id = excluded.chat_id`,
	);
	// Each chat's last row, read once, so a chunk joins it without a read.
	const tails = new Map<string, z.infer<typeof tailRow>>();
	const tail = (chat: string) => {
		const known = tails.get(chat);
		if (known !== undefined) return known;
		const found = selectTail.get(chat);
		const read =
			found === undefined ? { seq: -1, type: "" } : tailRow.parse(found);
		tails.set(chat, read);
		return read;
	};
	return {
		active(worktree) {
			const found = selectActive.get(worktree);
			return found === undefined ? undefined : activeRow.parse(found).chat_id;
		},
		activate(worktree, chat) {
			upsertActive.run(worktree, chat);
		},
		setAgentSession(chat, agentSession) {
			updateSession.run(agentSession, chat);
		},
		all() {
			return selectChats.all().map((raw) => {
				const row = chatRow.parse(raw);
				return {
					id: row.id,
					worktree: row.worktree_id,
					provider: row.provider,
					agentSession: row.agent_session,
				};
			});
		},
		events(chat) {
			return selectEvents.all(chat).map(parseEvent);
		},
		last(chat, types) {
			const found = selectLast.get(chat, JSON.stringify(types));
			return found === undefined ? undefined : parseEvent(found);
		},
		add({ id, worktree, provider, agentSession }) {
			insertChat.run(id, worktree, provider, agentSession, now());
		},
		append(chat, event) {
			const checked = agentEvent.parse(event);
			const last = tail(chat);
			if (
				(checked.type === "message" || checked.type === "thinking") &&
				checked.type === last.type
			) {
				joinChunk.run(checked.text, event.at, chat, last.seq);
				return;
			}
			const seq = last.seq + 1;
			insertEvent.run(chat, seq, JSON.stringify(checked));
			tails.set(chat, { seq, type: checked.type });
		},
		artifactFolders() {
			return selectFolders.all().map((raw) => folderRow.parse(raw).folder);
		},
	};
};
