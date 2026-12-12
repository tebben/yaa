import {
	eligibleTrackers,
	projectFieldKey,
	readChoices,
	readFields,
	withChoice,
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
			branchName: { auto: false, model: undefined, prompt: undefined },
			issueDrafting: { model: undefined, prompt: undefined, templates: true },
			defaultAgent: undefined,
			notify: {},
		});
	});

	it("turns an event's notifications on or off, or leaves it to the app", () => {
		const off = withChoice(config, {
			kind: "notify",
			event: "unread",
			on: false,
		});
		expect(off.config).toEqual({ "notify.unread": false });
		expect(readChoices(off).notify).toEqual({ unread: false });
		expect(
			withChoice(off, { kind: "notify", event: "unread", on: undefined })
				.config,
		).toEqual({});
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
			branchName: { auto: false, model: undefined, prompt: undefined },
			issueDrafting: { model: undefined, prompt: undefined, templates: true },
			defaultAgent: undefined,
			notify: {},
		});
		expect(
			readChoices(withChoice(chosen, { kind: "target", branch: undefined }))
				.target,
		).toBeUndefined();
		expect(
			withChoice(chosen, { kind: "tracker", connector: "jira" }).issueTracker,
		).toBe("jira");
	});

	it("stores per-project auto branch naming and model or prompt overrides", () => {
		const enabled = withChoice(
			withChoice(withChoice(config, { kind: "branchAuto", enabled: true }), {
				kind: "model",
				task: "branchName",
				model: { provider: "claude", model: "sonnet" },
			}),
			{ kind: "prompt", task: "branchName", text: "Use feat/<key>-<slug>" },
		);
		expect(readChoices(enabled).branchName).toEqual({
			auto: true,
			model: { provider: "claude", model: "sonnet" },
			prompt: "Use feat/<key>-<slug>",
		});
		const reset = withChoice(
			withChoice(withChoice(enabled, { kind: "branchAuto", enabled: false }), {
				kind: "model",
				task: "branchName",
				model: null,
			}),
			{ kind: "prompt", task: "branchName", text: "   " },
		);
		expect(reset.config).toEqual({});
	});

	it("stores the issue drafting overrides, with templates on unless switched off", () => {
		expect(readChoices(config).issueDrafting).toEqual({
			model: undefined,
			prompt: undefined,
			templates: true,
		});
		const off = withChoice(
			withChoice(config, { kind: "issueTemplates", enabled: false }),
			{ kind: "prompt", task: "issue", text: "Short issues" },
		);
		expect(off.config).toEqual({
			"issue.templates": false,
			"issue.prompt": "Short issues",
		});
		expect(readChoices(off).issueDrafting.templates).toBe(false);
		expect(
			withChoice(off, { kind: "issueTemplates", enabled: true }).config,
		).toEqual({ "issue.prompt": "Short issues" });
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
