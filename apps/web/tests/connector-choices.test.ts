import {
	eligibleTrackers,
	projectFieldKey,
	readChoiceList,
	readChoices,
	readFields,
	withChoice,
	writeChoiceList,
} from "@yaa/web/connector-choices";
import { describe, expect, it } from "vitest";

const connector = (
	id: string,
	categories: ("source-control" | "issue-tracker")[],
) => ({ id, title: id, categories, auth: { kind: "none" as const } });
const all = [
	connector("github", ["source-control", "issue-tracker"]),
	connector("gitlab", ["source-control", "issue-tracker"]),
	connector("jira", ["issue-tracker"]),
	connector("fake-connector", ["source-control", "issue-tracker"]),
];
const ids = (list: readonly { id: string }[]) => list.map(({ id }) => id);

describe("eligibleTrackers", () => {
	it("offers the connector of the origin and the ones that serve any repository", () => {
		expect(ids(eligibleTrackers(all, "github", null))).toEqual([
			"github",
			"jira",
		]);
		expect(ids(eligibleTrackers(all, "gitlab", null))).toEqual([
			"gitlab",
			"jira",
		]);
	});

	it("offers only the second kind for an origin no connector serves", () => {
		expect(ids(eligibleTrackers(all, undefined, null))).toEqual(["jira"]);
	});

	it("keeps the one already chosen", () => {
		expect(ids(eligibleTrackers(all, "github", "fake-connector"))).toEqual([
			"github",
			"jira",
			"fake-connector",
		]);
	});
});

describe("choices", () => {
	const config = { sourceControl: null, issueTracker: null, config: {} };

	it("reads the defaults for nothing chosen", () => {
		expect(readChoices(config)).toEqual({
			tracker: null,
			method: "merge",
			target: undefined,
			branchName: { auto: false },
			issueDrafting: { templates: true },
			defaultAgent: undefined,
		});
	});

	it("stores the default agent, and asks again once it is taken away", () => {
		const chosen = withChoice(config, {
			kind: "defaultAgent",
			provider: "claude",
		});
		expect(chosen.config).toEqual({ "agent.default": "claude" });
		expect(readChoices(chosen).defaultAgent).toBe("claude");
		expect(
			withChoice(chosen, { kind: "defaultAgent", provider: undefined }).config,
		).toEqual({});
	});

	it("changes one choice and leaves the others", () => {
		const chosen = withChoice(
			withChoice(config, { kind: "method", method: "squash" }),
			{ kind: "target", branch: "develop" },
		);
		expect(readChoices(chosen)).toEqual({
			tracker: null,
			method: "squash",
			target: "develop",
			branchName: { auto: false },
			issueDrafting: { templates: true },
			defaultAgent: undefined,
		});
		expect(
			readChoices(withChoice(chosen, { kind: "target", branch: undefined }))
				.target,
		).toBeUndefined();
		expect(
			withChoice(chosen, { kind: "tracker", connector: "jira" }).issueTracker,
		).toBe("jira");
	});

	it("stores branch naming from issues, and templates on unless switched off", () => {
		const enabled = withChoice(config, { kind: "branchAuto", enabled: true });
		expect(readChoices(enabled).branchName).toEqual({ auto: true });
		expect(
			withChoice(enabled, { kind: "branchAuto", enabled: false }).config,
		).toEqual({});
		const off = withChoice(config, { kind: "issueTemplates", enabled: false });
		expect(off.config).toEqual({ "issue.templates": false });
		expect(readChoices(off).issueDrafting.templates).toBe(false);
		expect(
			withChoice(off, { kind: "issueTemplates", enabled: true }).config,
		).toEqual({});
	});

	it("keeps what a tracker asks of the project under its id, and drops blank text", () => {
		const jira = {
			...connector("jira", ["issue-tracker"]),
			projectFields: [
				{ key: "projectKeys", label: "Keys", description: "Keys" },
				{ key: "parent", label: "Parent", description: "Parent" },
			],
		};
		const keyed = withChoice(config, {
			kind: "field",
			name: projectFieldKey("jira", "projectKeys"),
			text: " APP, WEB ",
		});
		expect(keyed.config).toEqual({ "jira.projectKeys": "APP, WEB" });
		expect(readFields(keyed, jira)).toEqual({
			projectKeys: "APP, WEB",
			parent: "",
		});
		expect(
			withChoice(keyed, {
				kind: "field",
				name: "jira.projectKeys",
				text: "  ",
			}).config,
		).toEqual({});
	});
});

describe("choice lists", () => {
	it("reads the values of a comma list, without blanks or spaces", () => {
		expect(readChoiceList(" APP, WEB ,,")).toEqual(["APP", "WEB"]);
		expect(readChoiceList("")).toEqual([]);
	});

	it("writes what it reads back", () => {
		expect(readChoiceList(writeChoiceList(["APP", "WEB"]))).toEqual([
			"APP",
			"WEB",
		]);
	});
});
