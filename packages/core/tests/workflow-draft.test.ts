import { describe, expect, it } from "vitest";
import { draftChange, replyWorkflow } from "../workflows.ts";

const workflow = {
	id: "hello",
	name: "Hello",
	start: "say",
	steps: { say: { type: "notify", with: { title: "Hi" } } },
};

describe("workflow drafts", () => {
	it("reads the workflow from a reply with text around it", () => {
		const reply = `Here it is:\n${JSON.stringify(workflow)}\nDone.`;
		expect(replyWorkflow(reply).steps["say"]?.type).toBe("notify");
	});

	it("names what is wrong with a reply", () => {
		expect(() => replyWorkflow("No can do")).toThrow(/did not reply/);
		expect(() => replyWorkflow("{ nope }")).toThrow(/not valid JSON/);
		expect(() => replyWorkflow(JSON.stringify({ id: "x" }))).toThrow(
			/does not fit the schema/,
		);
	});

	it("keeps the workflow's id and sends the workflow and the request", async () => {
		let sent = "";
		const changed = await draftChange(
			async (facts) => {
				sent = facts;
				return JSON.stringify({ ...workflow, id: "renamed", name: "Hey" });
			},
			{ steps: [], events: [], views: [] },
			replyWorkflow(JSON.stringify(workflow)),
			"Call it Hey",
		);
		expect(changed).toMatchObject({ id: "hello", name: "Hey" });
		expect(sent).toContain("The request:\nCall it Hey");
		expect(sent).toContain('"start": "say"');
	});
});
