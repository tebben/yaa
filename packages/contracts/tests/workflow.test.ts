import { describe, expect, it } from "vitest";
import {
	behaviourOf,
	leanDefinition,
	workflowDefinition,
} from "../workflow.ts";

const written = {
	id: "flow",
	name: "Flow",
	start: "check",
	steps: {
		check: {
			type: "shell",
			with: { command: "pnpm check", allowFailure: true },
			at: { x: 1, y: 2 },
		},
	},
};

describe("workflow files", () => {
	it("writes back only what differs from the defaults", () => {
		expect(leanDefinition(workflowDefinition.parse(written))).toEqual(written);
	});

	it("leaves where steps sit out of what a run does", () => {
		const moved = workflowDefinition.parse({
			...written,
			steps: { check: { ...written.steps.check, at: { x: 9, y: 9 } } },
		});
		expect(behaviourOf(moved)).toBe(
			behaviourOf(workflowDefinition.parse(written)),
		);
		expect(behaviourOf(moved)).not.toContain('"at"');
	});
});
