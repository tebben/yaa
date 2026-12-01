import { describe, expect, it } from "vitest";
import {
	ConnectorError,
	connectorAuthStatus,
	connectorCallResult,
	connectorReport,
} from "../connectors.ts";
import { gitIssuesProtocol, issueTrackerProtocol } from "../issue-tracker.ts";
import { jiraProtocol } from "../jira.ts";
import { paramsSchema, resultSchema } from "../protocol.ts";
import { sourceControlProtocol } from "../source-control.ts";

const repo = {
	host: "github.com",
	owner: "tebben",
	name: "yaa",
	fullPath: "tebben/yaa",
	remoteUrl: "https://github.com/tebben/yaa.git",
};

describe("connector contracts", () => {
	it("accepts valid connector auth status, reports and ConnectorError", () => {
		const auth = connectorAuthStatus.parse({
			state: "connected",
			account: "alice",
			hosts: [{ host: "github.com", account: "alice", state: "connected" }],
		});
		expect(auth.state).toBe("connected");

		const report = connectorReport.parse({
			state: "signed-out",
			version: "2.106.0",
			how: "Run gh auth login",
			hosts: [{ host: "gitlab.com", state: "error", problem: "no token" }],
		});
		expect(report.state).toBe("signed-out");

		const err = new ConnectorError("rate-limit", "slow down", 30_000);
		expect(err).toBeInstanceOf(Error);
		expect(err.kind).toBe("rate-limit");
		expect(err.retryAfterMs).toBe(30_000);

		expect(
			connectorCallResult.parse({
				ok: false,
				kind: "rate-limit",
				message: "slow down",
				retryAfterMs: 30_000,
			}),
		).toMatchObject({ ok: false, kind: "rate-limit", retryAfterMs: 30_000 });
	});

	it("validates sourceControlProtocol params and results", () => {
		const createParams = paramsSchema(
			sourceControlProtocol,
			"sc.createRequest",
		).parse({
			repo,
			title: "Add connectors",
			description: "Body",
			sourceBranch: "feat/connectors",
			targetBranch: "main",
		});
		expect(createParams.draft).toBe(false);

		const listResult = resultSchema(
			sourceControlProtocol,
			"sc.listRequests",
		).parse({
			requests: [
				{
					number: 12,
					title: "Search",
					description: "",
					state: "open",
					url: "https://github.com/tebben/yaa/pull/12",
					author: "demo",
					sourceBranch: "search",
					targetBranch: "main",
					fetchRef: "pull/12/head",
					headSha: "abc123",
					reviewState: "approved",
					mergeability: "mergeable",
					canMerge: true,
					checks: [
						{
							id: "job-1",
							name: "unit-tests",
							status: "failed",
							durationSeconds: 14,
							hasLog: true,
						},
					],
					createdAt: 1000,
					updatedAt: 2000,
				},
			],
		});
		expect(listResult.requests[0]?.checks[0]?.hasLog).toBe(true);
		expect(
			paramsSchema(sourceControlProtocol, "sc.mergeRequest").safeParse({
				repo,
				number: 0,
				method: "squash",
			}).success,
		).toBe(false);
	});

	it("validates gitIssuesProtocol and jiraProtocol, sharing issueTrackerProtocol", () => {
		expect(
			paramsSchema(issueTrackerProtocol, "issues.resolveId").parse({
				input: "123",
			}),
		).toEqual({ input: "123", prefix: "" });

		const gitList = resultSchema(gitIssuesProtocol, "issues.list").parse({
			issues: [
				{
					key: "42",
					title: "Bug",
					description: "Details",
					state: "open",
					assignee: null,
					url: "https://github.com/tebben/yaa/issues/42",
				},
			],
			counts: { open: 1, closed: 0 },
		});
		expect(gitList.issues[0]?.descriptionFormat).toBe("markdown");

		const jiraDetail = resultSchema(jiraProtocol, "issues.get").parse({
			issue: {
				key: "PROJ-12",
				title: "Connector",
				description: "Plain text",
				descriptionFormat: "plain",
				plainDescription: "Plain text",
				adfDescription: { type: "doc", version: 1, content: [] },
				state: "In Progress",
				stateCategory: "in-progress",
				assignee: "Alice",
				assigneeAccountId: "acc-1",
				issueType: "Task",
				sprint: "Sprint 4",
				priority: "High",
				labels: ["m4"],
				url: "https://example.atlassian.net/browse/PROJ-12",
				comments: [],
				transitions: [
					{
						id: "31",
						name: "Done",
						toStatus: "Done",
						toCategory: "done",
					},
				],
				createdAt: 1000,
				updatedAt: 2000,
			},
		});
		expect(
			resultSchema(issueTrackerProtocol, "issues.get").parse(jiraDetail).issue
				.key,
		).toBe("PROJ-12");
	});
});
