import { randomBytes } from "node:crypto";
import { basename } from "node:path";
import type { AgentEvent } from "@yaa/contracts/agent-events";
import {
	latestArtifacts,
	nextArtifact,
	toolWrites,
	writtenOutside,
} from "@yaa/contracts/artifacts";
import type { ArtifactStore } from "./artifact-store.ts";

export type ArtifactsOptions = {
	store: ArtifactStore;
	// A chat's events and its worktree's folder; throws for a chat that is gone.
	chat(sessionId: string): {
		events: readonly AgentEvent[];
		root: string;
	};
	// Adds an event to the chat, as one of its agent's.
	add(sessionId: string, event: AgentEvent): void;
	// The folders the stored chats' artifacts are in.
	folders(): readonly string[];
};

export type Publish = {
	path: string;
	title: string;
	summary?: string | undefined;
	entry?: string | undefined;
	id?: string | undefined;
};

// What agents publish for the user to look at, as events of their chats
// (docs/spec/05-agents-chat.md).
export const createArtifacts = ({
	store,
	chat,
	add,
	folders,
}: ArtifactsOptions) => {
	let operations: Promise<unknown> = Promise.resolve();
	const serialized = <T>(operation: () => Promise<T>): Promise<T> => {
		const result = operations.then(operation, operation);
		operations = result.then(
			() => undefined,
			() => undefined,
		);
		return result;
	};

	// Keeps a copy of the file or folder and adds it to the chat, as a new
	// artifact or a new version of one.
	const publish = async (
		sessionId: string,
		{ path, title, summary, entry, id }: Publish,
	) => {
		return serialized(async () => {
			const next = nextArtifact(chat(sessionId).events, path, id, () =>
				randomBytes(6).toString("hex"),
			);
			if (next === undefined) {
				throw new Error(`This chat has no artifact ${id}; leave id out`);
			}
			const kept = await store.keep(path, entry);
			const event = {
				type: "artifact" as const,
				...next,
				title,
				...(summary === undefined ? {} : { summary }),
				...kept,
				source: path,
			};
			add(sessionId, event);
			return event;
		});
	};

	return {
		publish,
		// The chat's artifacts, each as its latest version.
		list: (sessionId: string) => latestArtifacts(chat(sessionId).events),
		// Publishes a file the chat's agent wrote outside the worktree, for the
		// user who keeps it; any other path is refused, so that the app shows
		// only what the agent reported.
		async keep(sessionId: string, path: string) {
			const { events, root } = chat(sessionId);
			const calls = toolWrites(events);
			const published = new Set(
				events.flatMap((event) =>
					event.type === "artifact" ? [event.source] : [],
				),
			);
			if (!writtenOutside(calls, published, root).includes(path)) {
				throw new Error(`The agent did not write ${path}`);
			}
			return publish(sessionId, { path, title: basename(path) });
		},
		// Sweeps run after every publish, never beside one whose copy or event
		// is still under way.
		sweep: () => serialized(() => store.sweep(new Set(folders()))),
	};
};

export type Artifacts = ReturnType<typeof createArtifacts>;
