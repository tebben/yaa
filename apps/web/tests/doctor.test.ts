import type { DoctorItem } from "@yaa/contracts/doctor";
import { describe, expect, it } from "vitest";
import { doctorGroups, doctorSummary, messageParts } from "../doctor.ts";

const item = (
	id: string,
	group: DoctorItem["group"],
	state: DoctorItem["state"],
): DoctorItem => ({ id, group, title: id, state, message: "" });

const git = item("git", "tools", "ok");

describe("the environment check", () => {
	it("puts what needs a step first and quiets agents yaa can do without", () => {
		const [, agents] = doctorGroups([
			git,
			item("agy", "agents", "missing"),
			item("claude", "agents", "ok"),
			item("copilot", "agents", "signed-out"),
		]);
		expect(
			agents?.rows.map(({ item: { id }, optional }) => [id, optional]),
		).toEqual([
			["copilot", false],
			["claude", false],
			["agy", true],
		]);
	});

	it("keeps a missing agent a step while no agent is ready", () => {
		const [, agents] = doctorGroups([git, item("agy", "agents", "missing")]);
		expect(agents?.rows[0]?.optional).toBe(false);
	});

	it("says first whether yaa can work", () => {
		expect(
			doctorSummary([
				git,
				item("Claude Code", "agents", "ok"),
				item("Pi", "agents", "missing"),
			]),
		).toBe("Ready to use with Claude Code");
		expect(
			doctorSummary([
				git,
				item("git.identity", "tools", "warning"),
				item("Pi", "agents", "missing"),
			]),
		).toBe("No agent is ready yet · 2 items need a step");
		expect(
			doctorSummary([
				item("git", "tools", "missing"),
				item("Claude Code", "agents", "ok"),
			]),
		).toBe("yaa needs git first · 1 item needs a step");
	});

	it("sets code spans apart", () => {
		expect(messageParts("Install `gh` and retry.")).toEqual([
			{ text: "Install ", code: false },
			{ text: "gh", code: true },
			{ text: " and retry.", code: false },
		]);
	});
});
