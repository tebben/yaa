import type { QueuedPrompt } from "@yaa/contracts/agent-events";
import { describe, expect, it } from "vitest";
import { createPromptQueue } from "../agents.ts";

const message = (id: string): QueuedPrompt => ({
	id,
	text: id,
	attachments: [],
});

describe("prompt admission", () => {
	it("reserves dispatch and sends one queued message per completed turn", async () => {
		const dispatched: string[] = [];
		const first = Promise.withResolvers<void>();
		const queue = createPromptQueue({
			async send(one) {
				if (one.id === "first") await first.promise;
				dispatched.push(one.id);
				queue.started();
			},
			changed: () => {},
			failed: (error) => {
				throw error;
			},
		});
		const sending = queue.enqueue(message("first"));
		await queue.enqueue(message("second"));
		await queue.enqueue(message("third"));
		expect(queue.messages.map(({ id }) => id)).toEqual(["second", "third"]);
		first.resolve();
		await sending;
		expect(dispatched).toEqual(["first"]);
		await queue.ended(true);
		expect(dispatched).toEqual(["first", "second"]);
		expect(queue.messages.map(({ id }) => id)).toEqual(["third"]);
		await queue.ended(true);
		expect(dispatched).toEqual(["first", "second", "third"]);
	});

	it("keeps the next prompt behind a steering reply even when the turn ends meanwhile", async () => {
		const reply = Promise.withResolvers<void>();
		const sent: string[] = [];
		const queue = createPromptQueue({
			running: true,
			async send(one, steer) {
				if (steer) await reply.promise;
				sent.push(one.id);
				queue.started();
			},
			changed: () => {},
			failed: (error) => {
				throw error;
			},
		});
		const steering = queue.enqueue(message("steer"), true);
		await queue.enqueue(message("next"));
		await queue.ended(false);
		expect(sent).toEqual([]);
		reply.resolve();
		await steering;
		expect(sent).toEqual(["steer"]);
		await queue.ended(true);
		expect(sent).toEqual(["steer", "next"]);
	});

	it("cancels waiting messages and pauses the queue after a stopped or failed turn", async () => {
		const sent: string[] = [];
		const queue = createPromptQueue({
			running: true,
			async send(one) {
				sent.push(one.id);
				queue.started();
			},
			changed: () => {},
			failed: (error) => {
				throw error;
			},
		});
		await queue.enqueue(message("cancelled"));
		await queue.enqueue(message("waiting"));
		expect(queue.remove("cancelled").id).toBe("cancelled");
		await queue.ended(false);
		expect(sent).toEqual([]);
		await queue.enqueue(message("resume"));
		expect(sent).toEqual(["waiting"]);
		await queue.ended(true);
		expect(sent).toEqual(["waiting", "resume"]);
	});

	it("reports a dispatch failure and retains the message until the user resumes or cancels", async () => {
		const errors: unknown[] = [];
		const problem = new Error("The agent could not resume");
		const queue = createPromptQueue({
			async send() {
				throw problem;
			},
			changed: () => {},
			failed: (error) => errors.push(error),
		});
		await queue.enqueue(message("retry"));
		expect(errors).toEqual([problem]);
		expect(queue.messages.map(({ id }) => id)).toEqual(["retry"]);
		queue.remove("retry");
		expect(queue.messages).toEqual([]);
	});

	it("dispatches steering after an in-flight send, ahead of ordinary queued messages", async () => {
		const first = Promise.withResolvers<void>();
		const sent: string[] = [];
		const queue = createPromptQueue({
			async send(one) {
				if (one.id === "first") await first.promise;
				sent.push(one.id);
				queue.started();
			},
			changed: () => {},
			failed: (error) => {
				throw error;
			},
		});
		const starting = queue.enqueue(message("first"));
		await queue.enqueue(message("ordinary"));
		await queue.enqueue(message("steer"), true);
		first.resolve();
		await starting;
		expect(sent).toEqual(["first", "steer"]);
		expect(queue.messages.map(({ id }) => id)).toEqual(["ordinary"]);
	});

	it("keeps a restored queue paused until the user sends or steers", async () => {
		const sent: string[] = [];
		const queue = createPromptQueue({
			initial: [message("first"), message("picked")],
			async send(one) {
				sent.push(one.id);
				queue.started();
			},
			changed: () => {},
			failed: (error) => {
				throw error;
			},
		});
		await queue.ended(true);
		expect(sent).toEqual([]);
		await queue.steer("picked");
		expect(sent).toEqual(["picked"]);
		await queue.ended(true);
		expect(sent).toEqual(["picked", "first"]);
	});
});
