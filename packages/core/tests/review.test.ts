import type { AgentEvent, QueuedPrompt } from "@yaa/contracts/agent-events";
import type { Annotation, AnnotationSource } from "@yaa/contracts/annotations";
import type { ReviewView } from "@yaa/contracts/review";
import type {
	ChangeRequest,
	ReviewComment,
} from "@yaa/contracts/source-control";
import { describe, expect, it } from "vitest";
import { createPromptQueue } from "../agents.ts";
import { createAnnotations } from "../annotations.ts";
import {
	createReviews,
	diffLines,
	type HostRequest,
	publishPlan,
	reviewSessionEvent,
} from "../review.ts";
import {
	createAnnotationStore,
	createReviewStore,
	migrate,
	migrations,
	openDatabase,
} from "../storage.ts";

const BASE = "b".repeat(40);
const HEAD = "c".repeat(40);

const request = (author: string): ChangeRequest => ({
	number: 7,
	title: "Greet more",
	description: "Closes #3",
	state: "open",
	url: "https://host/pr/7",
	author,
	sourceBranch: "feature",
	targetBranch: "main",
	fetchRef: "pull/7/head",
	headSha: HEAD,
	reviewState: "none",
	mergeability: "mergeable",
	canMerge: true,
	checks: [],
	createdAt: 0,
	updatedAt: 0,
});

const DIFF = `diff --git a/a.ts b/a.ts
--- a/a.ts
+++ b/a.ts
@@ -1,2 +1,3 @@
 one
+two
 three
`;

const setUp = (
	options: {
		found?: HostRequest | null;
		comments?: ReviewComment[];
		changedSince?: (commit: string) => string[];
		head?: () => string;
		prompt?: (text: string) => Promise<void>;
	} = {},
) => {
	const db = openDatabase(":memory:");
	migrate(db, migrations);
	db.exec(`INSERT INTO projects VALUES ('p', '/r', 'r', 'main', 0, NULL);
		INSERT INTO worktrees VALUES ('w', 'p', 'feature', '/r', 0, 0, NULL, 'ask', NULL, NULL);`);
	const files = new Map<string, string>([
		["worktree:a.ts", "one\ntwo\nthree\n"],
		[`${HEAD}:a.ts`, "one\ntwo\nthree\n"],
		[`${BASE}:a.ts`, "one\nthree\n"],
	]);
	const read = async (source: AnnotationSource, path: string) =>
		files.get(`${typeof source === "string" ? source : source.commit}:${path}`);
	const annotations = createAnnotations({
		store: createAnnotationStore(db),
		read: (_worktree, source, path) => read(source, path),
		send: async () => {},
		changed: () => {},
	});
	const prompts: string[] = [];
	const views: (ReviewView | null)[] = [];
	const submitted: unknown[] = [];
	const configs: unknown[] = [];
	let working = false;
	let chatCount = 0;
	let messageCount = 0;
	const queues = new Map<string, ReturnType<typeof createPromptQueue>>();
	const queue = (chat: string) => {
		const existing = queues.get(chat);
		if (existing !== undefined) return existing;
		const created = createPromptQueue({
			running: working,
			async send(message) {
				if (options.prompt !== undefined) await options.prompt(message.text);
				prompts.push(message.text);
				if (message.review !== undefined)
					await reviews.promptStarted(chat, message.review);
			},
			changed: () => reviews.queueChanged("w", chat),
			failed: (error) => {
				throw error;
			},
		});
		queues.set(chat, created);
		return created;
	};
	const found =
		options.found === undefined
			? {
					request: request("ann"),
					term: "Pull request",
					fork: false,
					account: "me",
				}
			: options.found;
	const engine = createReviews({
		store: createReviewStore(db),
		annotations,
		worktree: () => ({
			path: "/r",
			target: "main",
			issue: undefined,
			bypass: false,
		}),
		git: {
			branchChanges: async () => ({
				base: { target: "main", ref: "main", commit: BASE },
				files: [{ path: "a.ts", kind: "modified", added: 1, removed: 0 }],
			}),
			subjectsSince: async () => ["Greet twice"],
			diffBetween: async () => DIFF,
			changedSince: async (_dir, commit) =>
				options.changedSince?.(commit) ?? [],
			commitOf: async (_dir, revision) => {
				const currentHead = options.head?.() ?? HEAD;
				return revision === "HEAD"
					? currentHead
					: revision === HEAD
						? HEAD
						: undefined;
			},
			read: (_dir, source, path) => read(source, path),
		},
		host: {
			request: async () => found,
			issue: async (_worktree, key) => ({
				title: `Issue ${key}`,
				description: "Say hi twice",
				url: `https://host/issues/${key}`,
			}),
			async submit(_worktree, review) {
				submitted.push(review);
				return { url: "https://host/pr/7#review", outcome: "comment" as const };
			},
			reply: async (_worktree, reply) => ({
				id: "r2",
				threadId: reply.threadId,
				author: "me",
				body: reply.body,
				path: "a.ts",
				side: "new",
				startLine: 2,
				endLine: 2,
				resolved: false,
				createdAt: 5,
			}),
			comments: async () => options.comments ?? [],
		},
		agents: {
			start: async () => `chat-${++chatCount}`,
			prompt(chat, text, details) {
				const message: QueuedPrompt = {
					id: `message-${++messageCount}`,
					text,
					attachments: [],
					...details,
				};
				return queue(chat).enqueue(message);
			},
			queued: (chat) => queue(chat).messages,
			dequeue: (chat, id) => queue(chat).remove(id),
			name: (provider) => (provider === "copilot" ? "Copilot" : "Claude"),
			provider: () => "claude",
			async setConfig(chat, id, value) {
				configs.push({ chat, id, value });
			},
			yaaServer: () => "on",
		},
		instructions: () => "Review it well.",
		skill: async () => false,
		changed: (_worktree, view) => views.push(view),
		failed: (_worktree, what, error) => {
			throw new Error(`${what}: ${String(error)}`);
		},
		now: () => 1,
	});
	const reviews = {
		...engine,
		async turnEnded(chat: string, success = true) {
			engine.turnEnded(chat, success);
			await queues.get(chat)?.ended(success);
		},
	};
	const start = () =>
		reviews.start("w", {
			provider: "claude",
			references: [],
			skill: false,
		});
	return {
		reviews,
		annotations,
		files,
		prompts,
		views,
		submitted,
		configs,
		start,
		work: (on: boolean) => {
			working = on;
			if (on) for (const queued of queues.values()) queued.started();
		},
	};
};

describe("a review", () => {
	it("finds what it compares with, and what it is checked against", async () => {
		const { reviews } = setUp();
		const start = await reviews.prepare("w");
		expect(start).toMatchObject({
			base: { commit: BASE },
			files: 1,
			added: 1,
			own: false,
			tools: "on",
			references: [
				{ kind: "request", number: 7 },
				{ kind: "issue", key: "3", title: "Issue 3" },
			],
		});
	});

	it("is the user's own without a request, or on one they opened", async () => {
		expect((await setUp({ found: null }).reviews.prepare("w")).own).toBe(true);
		const mine = setUp({
			found: {
				request: request("Me"),
				term: "Pull request",
				fork: false,
				account: "me",
			},
		});
		expect((await mine.reviews.prepare("w")).own).toBe(true);
	});

	it("starts one chat with the model picked, and tells it the review's facts", async () => {
		const { reviews, prompts, configs } = setUp();
		await reviews.start("w", {
			provider: "claude",
			references: [],
			skill: false,
			config: { id: "model", value: "opus" },
		});
		expect(reviews.chat("w")).toBe("chat-1");
		expect(configs).toEqual([{ chat: "chat-1", id: "model", value: "opus" }]);
		expect(prompts).toHaveLength(1);
		expect(prompts[0]).toContain("Review it well.");
		expect(prompts[0]).toContain("Greet twice");
	});

	it("queues what it sends while the chat's turn runs, and sends it at its end", async () => {
		const { reviews, annotations, prompts, start, work } = setUp();
		await start();
		const one = await reviews.tools.addFinding("w", "chat-1", {
			path: "a.ts",
			startLine: 2,
			title: "Two is not enough",
			body: "Greet three times",
			axis: "spec",
			weight: "must",
		});
		work(true);
		await reviews.fix("w", [one.id]);
		await reviews.ask("w", one.id, "Why three?");
		expect(reviews.get("w")).toMatchObject({ queued: [one.id], waiting: 2 });
		expect(prompts).toHaveLength(1);
		expect(annotations.current("w")).toMatchObject([
			{
				state: "open",
				replies: [{ author: { kind: "you" }, text: "Why three?" }],
			},
		]);

		work(false);
		await reviews.turnEnded("other-chat");
		expect(prompts).toHaveLength(1);
		await reviews.turnEnded("chat-1");
		expect(reviews.get("w")).toMatchObject({ queued: [], waiting: 0 });
		expect(prompts).toHaveLength(3);
		expect(prompts[1]).toContain("Greet three times");
		expect(prompts[2]).toContain("Why three?");
	});

	it("reserves a turn while a prompt is being dispatched", async () => {
		const dispatch = Promise.withResolvers<void>();
		const { reviews, start } = setUp({
			prompt: (text) =>
				text === "first" ? dispatch.promise : Promise.resolve(),
		});
		await start();
		const first = reviews.send("w", "first", []);
		await reviews.send("w", "second", []);
		expect(reviews.get("w")).toMatchObject({ waiting: 1 });
		dispatch.resolve();
		await first;
	});

	it("cancels a queued fix without sending or verifying it", async () => {
		const { reviews, annotations, prompts, start, work } = setUp();
		await start();
		const finding = await reviews.tools.addFinding("w", "chat-1", {
			title: "Bug",
			body: "Broken",
			axis: "correctness",
			weight: "must",
		});
		work(true);
		await reviews.fix("w", [finding.id]);
		const action = reviews.get("w")?.actions[0];
		expect(action?.label).toBe("Fix 1 finding");
		if (action === undefined) throw new Error("No queued fix");
		await reviews.cancelQueued("w", action.id);
		expect(reviews.get("w")).toMatchObject({
			waiting: 0,
			queued: [],
			actions: [],
		});
		expect(annotations.current("w")[0]?.state).toBe("open");
		work(false);
		await reviews.turnEnded("chat-1");
		await reviews.turnEnded("chat-1");
		expect(prompts).toHaveLength(1);
	});

	it("anchors findings on the new side, the base's, a file or the whole change", async () => {
		const { reviews, start } = setUp();
		await start();
		const finding = {
			title: "T",
			body: "B",
			axis: "correctness",
			weight: "could",
		} as const;
		const added = [
			await reviews.tools.addFinding("w", "chat-1", {
				...finding,
				path: "a.ts",
				startLine: 2,
			}),
			await reviews.tools.addFinding("w", "chat-1", {
				...finding,
				path: "a.ts",
				startLine: 2,
				side: "base",
			}),
			await reviews.tools.addFinding("w", "chat-1", {
				...finding,
				path: "a.ts",
			}),
			await reviews.tools.addFinding("w", "chat-1", finding),
		];
		expect(added.map(({ anchor }) => anchor)).toMatchObject([
			{ scope: "lines", source: "worktree", snippet: { lines: ["two"] } },
			{
				scope: "lines",
				source: { commit: BASE },
				snippet: { lines: ["three"] },
			},
			{ scope: "file", path: "a.ts" },
			{ scope: "change" },
		]);
		expect(added[0]).toMatchObject({
			author: { kind: "agent", name: "Claude" },
			unread: true,
		});
		await expect(
			reviews.tools.addFinding("w", "chat-1", {
				...finding,
				path: "a.ts",
				startLine: 9,
			}),
		).rejects.toThrow("lines 9-9 are not in it");
	});

	it("lets the agent change only its own findings, and reply to any", async () => {
		const { reviews, annotations, start } = setUp();
		await start();
		const theirs = await annotations.add("w", {
			anchor: { scope: "change" },
			text: "Mine",
		});
		await expect(
			reviews.tools.updateFinding("w", "chat-1", {
				id: theirs.id,
				body: "Changed",
			}),
		).rejects.toThrow("Only your own findings");
		await reviews.tools.reply("w", "chat-1", theirs.id, "Fair point");
		await reviews.tools.updateFinding("w", "chat-1", {
			id: theirs.id,
			state: "resolved",
		});
		expect(annotations.current("w")).toMatchObject([
			{
				text: "Mine",
				state: "resolved",
				replies: [{ author: { kind: "agent" }, text: "Fair point" }],
			},
		]);
	});

	it("publishes picked findings inline where the request's diff shows their lines", async () => {
		const { reviews, start, submitted } = setUp();
		await start();
		const inline = await reviews.tools.addFinding("w", "chat-1", {
			path: "a.ts",
			startLine: 2,
			title: "Name",
			body: "Say why",
			axis: "standards",
			weight: "could",
			suggestion: "two // twice",
		});
		const whole = await reviews.tools.addFinding("w", "chat-1", {
			title: "Tests",
			body: "None added",
			axis: "correctness",
			weight: "must",
		});
		expect(await reviews.plan("w", [inline.id, whole.id])).toEqual({
			inline: [inline.id],
			summary: [{ id: whole.id, why: "change" }],
			needsPush: false,
		});
		expect(
			await reviews.publish(
				"w",
				[inline.id, whole.id],
				"requestChanges",
				"See",
			),
		).toEqual({ url: "https://host/pr/7#review", verdict: "comment" });
		expect(submitted).toMatchObject([
			{
				number: 7,
				headSha: HEAD,
				outcome: "requestChanges",
				comments: [
					{
						path: "a.ts",
						side: "new",
						startLine: 2,
						body: "**Name**\n\nSay why\n\n```suggestion\ntwo // twice\n```",
					},
				],
			},
		]);
		expect(reviews.get("w")).not.toBeNull();
	});

	it("publishes only a comment on the user's own request", async () => {
		const { reviews, start } = setUp({
			found: {
				request: request("me"),
				term: "Pull request",
				fork: false,
				account: "me",
			},
		});
		await start();
		await expect(reviews.publish("w", [], "approve", "Fine")).rejects.toThrow(
			"only comments on your own request",
		);
	});

	it("shows reviewers' threads as their annotations, once", async () => {
		const comment = (extra: Partial<ReviewComment>): ReviewComment => ({
			id: "c1",
			threadId: "t1",
			author: "bob",
			body: "Why two?",
			path: "a.ts",
			side: "new",
			startLine: 2,
			endLine: 2,
			resolved: false,
			createdAt: 1,
			...extra,
		});
		const { reviews, annotations, start } = setUp({
			comments: [
				comment({}),
				comment({ id: "c2", author: "ann", body: "Agreed", createdAt: 2 }),
				comment({ id: "c3", threadId: "t3", author: "me", body: "My own" }),
			],
		});
		await start();
		// The panel reads them as starting does.
		await Promise.all([reviews.syncComments("w"), reviews.syncComments("w")]);
		expect(annotations.current("w")).toMatchObject([
			{
				author: { kind: "reviewer", login: "bob" },
				thread: "t1",
				anchor: { scope: "lines", startLine: 2 },
				replies: [
					{ author: { kind: "reviewer", login: "ann" }, text: "Agreed" },
				],
			},
		]);

		const [thread] = annotations.current("w");
		if (thread === undefined) throw new Error("No thread");
		await reviews.replyToHost("w", thread.id, "Because twice");
		expect(annotations.current("w")[0]?.replies).toMatchObject([
			{ text: "Agreed" },
			{ author: { kind: "you" }, text: "Because twice" },
		]);
	});

	it("re-reviews only what changed since the last reviewed commit", async () => {
		let currentHead = HEAD;
		const nextHead = "d".repeat(40);
		const { reviews, prompts, files } = setUp({
			changedSince: () => ["a.ts"],
			head: () => currentHead,
		});
		files.set("worktree:b.ts", "untouched\n");
		await reviews.start("w", {
			provider: "claude",
			references: [],
			skill: false,
		});
		expect(reviews.get("w")?.reviewedCommit).toBe(HEAD);
		const onChanged = await reviews.tools.addFinding("w", "chat-1", {
			axis: "correctness",
			weight: "must",
			title: "Bug in a",
			body: "Breaks on empty input",
			path: "a.ts",
			startLine: 1,
		});
		const onUnchanged = await reviews.tools.addFinding("w", "chat-1", {
			axis: "standards",
			weight: "could",
			title: "Nit in b",
			body: "Rename variable",
			path: "b.ts",
			startLine: 1,
		});
		currentHead = nextHead;
		await reviews.rereview("w");
		const prompt = prompts.at(-1) ?? "";
		expect(prompt).toContain(`git diff ${HEAD}...HEAD`);
		expect(prompt).toContain(`[#${onChanged.number}]`);
		expect(prompt).not.toContain(`[#${onUnchanged.number}]`);
		expect(prompt).toContain("1 other open finding is on unchanged files");
		expect(reviews.get("w")?.reviewedCommit).toBe(nextHead);
	});

	it("stores reproducible evidence on findings and updates", async () => {
		const { reviews, annotations } = setUp();
		await reviews.start("w", {
			provider: "claude",
			references: [],
			skill: false,
		});
		const added = await reviews.tools.addFinding("w", "chat-1", {
			axis: "correctness",
			weight: "must",
			title: "Null dereference",
			body: "Crashes when empty",
			path: "a.ts",
			startLine: 1,
			evidence: {
				command: "vitest run a.test.ts",
				output: "FAIL a.test.ts",
				passed: false,
			},
		});
		expect(added.finding?.evidence).toEqual({
			command: "vitest run a.test.ts",
			output: "FAIL a.test.ts",
			passed: false,
		});
		await reviews.tools.updateFinding("w", "chat-1", {
			id: added.id,
			state: "resolved",
			evidence: {
				command: "vitest run a.test.ts",
				output: "PASS a.test.ts",
				passed: true,
			},
		});
		expect(annotations.current("w")[0]?.finding?.evidence).toEqual({
			command: "vitest run a.test.ts",
			output: "PASS a.test.ts",
			passed: true,
		});
	});

	const bug = (reviews: ReturnType<typeof setUp>["reviews"]) =>
		reviews.tools.addFinding("w", "chat-1", {
			axis: "correctness",
			weight: "must",
			title: "First bug",
			body: "Broken",
			path: "a.ts",
			startLine: 1,
		});

	it("sends a fix with how the user wants it, then verifies just those findings", async () => {
		const { reviews, annotations, prompts, start } = setUp();
		await start();
		const first = await bug(reviews);
		const second = await reviews.tools.addFinding("w", "chat-1", {
			axis: "standards",
			weight: "could",
			title: "Other nit",
			body: "Keep open",
			path: "a.ts",
			startLine: 2,
		});
		await reviews.fix("w", [first.id], "Guard the empty case");
		expect(prompts.at(-1)).toContain("Fix these review findings");
		expect(prompts.at(-1)).toContain(
			"How the user wants them fixed:\nGuard the empty case",
		);
		expect(prompts.at(-1)).toContain(`[#${first.number}]`);
		expect(reviews.get("w")?.active).toEqual({
			action: "fix",
			ids: [first.id],
		});
		expect(annotations.current("w")[0]?.state).toBe("sent");

		await reviews.turnEnded("chat-1");
		expect(prompts.at(-1)).toContain("Verify just these findings");
		expect(prompts.at(-1)).toContain(`[#${first.number}]`);
		expect(prompts.at(-1)).not.toContain(`[#${second.number}]`);
		expect(reviews.get("w")?.active).toEqual({
			action: "verify",
			ids: [first.id],
		});
		// The verification's own end verifies nothing again.
		const count = prompts.length;
		await reviews.turnEnded("chat-1");
		expect(prompts.length).toBe(count);
		expect(reviews.get("w")?.active).toBeNull();
	});

	it("gives a stopped fix's findings back as open, without verifying", async () => {
		const { reviews, annotations, prompts, start } = setUp();
		await start();
		const first = await bug(reviews);
		await reviews.fix("w", [first.id]);
		const count = prompts.length;
		await reviews.turnEnded("chat-1", false);
		expect(annotations.current("w")[0]?.state).toBe("open");
		expect(prompts.length).toBe(count);
		expect(reviews.get("w")?.active).toBeNull();
	});

	it("leaves a finding the verification did not resolve as sent, to verify again or move back", async () => {
		const { reviews, annotations, prompts, start } = setUp();
		await start();
		const first = await bug(reviews);
		await reviews.fix("w", [first.id]);
		await reviews.turnEnded("chat-1");
		// The agent ends the verification without calling a tool.
		await reviews.turnEnded("chat-1");
		expect(annotations.current("w")[0]?.state).toBe("sent");
		expect(reviews.get("w")).toMatchObject({ active: null, queued: [] });

		await reviews.verify("w", [first.id]);
		expect(prompts.at(-1)).toContain("Verify just these findings");
		await reviews.tools.updateFinding("w", "chat-1", {
			id: `[#${first.number}]`,
			state: "resolved",
			note: "Read the guard; nothing to run.",
		});
		await reviews.turnEnded("chat-1");
		expect(annotations.current("w")[0]?.state).toBe("resolved");

		const second = await bug(reviews);
		await reviews.fix("w", [second.id]);
		await annotations.update("w", second.id, { state: "open" });
		const count = prompts.length;
		await reviews.turnEnded("chat-1");
		expect(prompts.length).toBe(count);
		await expect(reviews.verify("w", [second.id])).rejects.toThrow(
			"None of these findings waits to be verified",
		);
	});

	it("reviews the whole branch again when nothing changed since the last review", async () => {
		const { reviews, prompts, start } = setUp();
		await start();
		await reviews.turnEnded("chat-1");
		await reviews.rereview("w");
		expect(prompts.at(-1)).toContain("Review it well.");
		expect(prompts.at(-1)).toContain("Answer the user's questions in full");
	});

	it("stores the agent's suggested reading order", async () => {
		const { reviews } = setUp();
		await reviews.start("w", {
			provider: "claude",
			references: [],
			skill: false,
		});
		reviews.tools.setReadingOrder("w", [
			{ path: "a.ts", risk: "high", summary: "Main entry point." },
		]);
		expect(reviews.get("w")?.readingOrder).toEqual([
			{ path: "a.ts", risk: "high", summary: "Main entry point." },
		]);
	});

	it("drafts replies for reviewers' threads and clears them when posted or discarded", async () => {
		const { reviews, annotations, prompts } = setUp({
			comments: [
				{
					id: "c1",
					threadId: "t1",
					author: "ann",
					body: "Why not cache this?",
					path: "a.ts",
					side: "new",
					startLine: 2,
					endLine: 2,
					resolved: false,
					createdAt: 1,
				},
			],
		});
		await reviews.start("w", {
			provider: "claude",
			references: [],
			skill: false,
		});
		const thread = annotations.current("w")[0];
		expect(thread).toBeDefined();
		if (thread === undefined) return;
		await reviews.draftReplies("w", [thread.id]);
		expect(prompts.at(-1)).toContain("review_draft_reply");
		expect(prompts.at(-1)).toContain(`[#${thread.number}]`);
		await reviews.tools.draftReply(
			"w",
			`#${thread.number}`,
			"reply",
			"Good catch, added a cache.",
		);
		expect(annotations.current("w")[0]?.draft).toEqual({
			kind: "reply",
			text: "Good catch, added a cache.",
			at: 1,
		});
		await reviews.replyToHost("w", thread.id, "Good catch, added a cache.");
		expect(annotations.current("w")[0]?.draft).toBeUndefined();
		await reviews.tools.draftReply("w", thread.id, "fix", "Extract helper.");
		await reviews.clearDraft("w", thread.id);
		expect(annotations.current("w")[0]?.draft).toBeUndefined();
	});

	it("runs an independent second opinion and marks agreed findings", async () => {
		const { reviews, annotations, prompts } = setUp();
		await reviews.start("w", {
			provider: "claude",
			references: [],
			skill: false,
		});
		const primary = await reviews.tools.addFinding("w", "chat-1", {
			axis: "correctness",
			weight: "must",
			title: "Missing null check",
			body: "Crashes on null",
			path: "a.ts",
			startLine: 2,
		});
		await reviews.secondOpinion("w", {
			provider: "copilot",
			skill: false,
		});
		const second = reviews.get("w")?.secondOpinion;
		expect(second).toMatchObject({ agent: "Copilot" });
		// The second-opinion prompt hides the first agent's findings.
		expect(prompts.at(-1)).toContain("independent second opinion");
		expect(prompts.at(-1)).not.toContain(primary.id);
		if (second === undefined) return;
		// Overlapping finding on same axis marks the existing one agreed.
		const agreed = await reviews.tools.addFinding("w", second.chat, {
			axis: "correctness",
			weight: "must",
			title: "Null dereference",
			body: "Confirmed crash on null",
			path: "a.ts",
			startLine: 2,
		});
		expect(agreed.id).toBe(primary.id);
		expect(annotations.current("w")).toHaveLength(1);
		expect(annotations.current("w")[0]?.finding?.agreedBy).toEqual(["Copilot"]);
		// A distinct finding on another axis is added under the second agent.
		const unique = await reviews.tools.addFinding("w", second.chat, {
			axis: "standards",
			weight: "could",
			title: "Extract helper",
			body: "Function is long",
			path: "a.ts",
			startLine: 1,
		});
		expect(unique.author).toEqual({ kind: "agent", name: "Copilot" });
		expect(annotations.current("w")).toHaveLength(2);
		await reviews.tools.reply("w", second.chat, unique.id, "Still holds");
		expect(annotations.current("w")[1]?.replies[0]?.author).toEqual({
			kind: "agent",
			name: "Copilot",
		});
		reviews.tools.setSummary("w", second.chat, {
			verdict: "needsChanges",
			text: "Confirmed null bug.",
		});
		expect(reviews.get("w")?.secondOpinion?.summary).toEqual({
			verdict: "needsChanges",
			text: "Confirmed null bug.",
		});
		// The review's own agent, working at the same time, keeps its name and
		// its summary.
		const own = await reviews.tools.addFinding("w", "chat-1", {
			axis: "spec",
			weight: "could",
			title: "Missing doc",
			body: "The spec does not say",
		});
		expect(own.author).toEqual({ kind: "agent", name: "Claude" });
		reviews.tools.setSummary("w", "chat-1", {
			verdict: "looksGood",
			text: "Fine after the fix.",
		});
		expect(reviews.get("w")?.summary?.text).toBe("Fine after the fix.");
		expect(reviews.get("w")?.secondOpinion?.summary?.text).toBe(
			"Confirmed null bug.",
		);
	});
});

describe("a chat's events for its review", () => {
	const routed = (event: AgentEvent) => {
		const calls: unknown[][] = [];
		reviewSessionEvent(
			{
				queueChanged: (...args) => void calls.push(["queueChanged", ...args]),
				promptStarted: async (...args) =>
					void calls.push(["promptStarted", ...args]),
				turnEnded: (...args) => void calls.push(["turnEnded", ...args]),
			},
			{ sessionId: "s1", worktree: "w1", provider: "p", seq: 0, event },
		);
		return calls;
	};

	it("tell it its queue changed and a review action started", () => {
		expect(routed({ type: "queue", messages: [] })).toEqual([
			["queueChanged", "w1", "s1"],
		]);
		const review = { worktree: "w1", ids: ["a"], action: "fix" as const };
		expect(
			routed({ type: "prompt", text: "Fix", attachments: [], review }),
		).toEqual([["promptStarted", "s1", review]]);
	});

	it("end its turn, failed unless it ended on its own", () => {
		expect(routed({ type: "turn.end", stopReason: "end_turn" })).toEqual([
			["turnEnded", "s1", true],
		]);
		expect(routed({ type: "turn.end", stopReason: "cancelled" })).toEqual([
			["turnEnded", "s1", false],
		]);
		expect(routed({ type: "error", message: "gone" })).toEqual([
			["turnEnded", "s1", false],
		]);
		expect(routed({ type: "interrupted" })).toEqual([
			["turnEnded", "s1", false],
		]);
		expect(routed({ type: "resuming" })).toEqual([]);
	});
});

describe("the lines a diff shows", () => {
	it("are each hunk's, on both sides", () => {
		expect(diffLines(DIFF).get("a.ts")).toEqual({
			old: [{ start: 1, end: 2 }],
			new: [{ start: 1, end: 3 }],
		});
	});

	it("put a finding outside them, or on changed text, in the summary", () => {
		const anchor: Annotation["anchor"] & { scope: "lines" } = {
			scope: "lines",
			path: "a.ts",
			source: "worktree",
			startLine: 5,
			endLine: 5,
			snippet: { before: [], lines: ["x"], after: [] },
		};
		const one: Annotation = {
			id: "1",
			anchor,
			author: { kind: "you" },
			text: "T",
			state: "open",
			stale: false,
			replies: [],
			pick: "yes",
			unread: false,
			at: 0,
		};
		const facts = {
			lines: diffLines(DIFF),
			base: BASE,
			changedSinceHead: new Set<string>(),
			needsPush: true,
		};
		expect(publishPlan([one], facts).summary).toEqual([
			{ id: "1", why: "notInDiff" },
		]);
		expect(
			publishPlan(
				[{ ...one, anchor: { ...anchor, startLine: 2, endLine: 2 } }],
				{ ...facts, changedSinceHead: new Set(["a.ts"]) },
			).summary,
		).toEqual([{ id: "1", why: "changed" }]);
	});
});
