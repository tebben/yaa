import { describe, expect, it } from "vitest";
import {
	classifyGhError,
	ghFileUrl,
	ghLabelArgs,
	ghRepoArg,
	ghReviewPayload,
	parseGhAuthStatus,
	parseGhIssueCounts,
	parseGhIssueDetail,
	parseGhLabels,
	parseGhLogins,
	parseGhPullRequest,
	parseGhReply,
	parseGhReviewComments,
	parseGhVersion,
	parseGhVisibility,
	resolveGhIssueId,
} from "../parsers.ts";

describe("github parsers", () => {
	it("parses version, auth status JSON and text fallback", () => {
		expect(parseGhVersion("gh version 2.106.0 (2026-11-25)\nhttps://...")).toBe(
			"2.106.0",
		);

		expect(parseGhAuthStatus(JSON.stringify({ hosts: {} }), "")).toEqual({
			state: "signed-out",
			how: "Sign in with `gh auth login` in a terminal.",
		});

		expect(
			parseGhAuthStatus(
				JSON.stringify({
					hosts: {
						"github.com": [
							{
								active: true,
								host: "github.com",
								login: "tebben",
								state: "success",
							},
						],
						"ghe.internal": [
							{
								active: true,
								host: "ghe.internal",
								login: "work",
								state: "error",
								error: "token expired",
							},
						],
					},
				}),
				"",
			),
		).toEqual({
			state: "connected",
			account: "tebben",
			hosts: [
				{ host: "github.com", account: "tebben", state: "connected" },
				{
					host: "ghe.internal",
					account: "work",
					state: "error",
					problem: "token expired",
				},
			],
		});
	});

	it("parses pull request checks, Actions job ids and review threads", () => {
		const pr = parseGhPullRequest({
			number: 42,
			title: "Connectors",
			body: "Body text",
			state: "OPEN",
			url: "https://github.com/tebben/yaa/pull/42",
			author: { login: "alice" },
			headRefName: "feat/connectors",
			baseRefName: "main",
			headRefOid: "abc123",
			isCrossRepository: true,
			headRepositoryOwner: { login: "bob" },
			headRepository: { name: "yaa" },
			isDraft: false,
			reviewDecision: "APPROVED",
			mergeable: "MERGEABLE",
			mergeStateStatus: "CLEAN",
			statusCheckRollup: [
				{
					__typename: "CheckRun",
					name: "test",
					workflowName: "CI",
					status: "COMPLETED",
					conclusion: "FAILURE",
					startedAt: "2026-12-01T10:00:00Z",
					completedAt: "2026-12-01T10:00:15Z",
					detailsUrl: "https://github.com/tebben/yaa/actions/runs/99/job/777",
				},
			],
			createdAt: "2026-12-01T09:00:00Z",
			updatedAt: "2026-12-01T10:00:15Z",
		});
		expect(pr.state).toBe("open");
		expect(pr.reviewState).toBe("approved");
		expect(pr.canMerge).toBe(true);
		expect(pr.sourceRepo).toBe("bob/yaa");
		expect(pr.checks[0]).toMatchObject({
			id: "777",
			name: "test",
			status: "failed",
			durationSeconds: 15,
			hasLog: true,
		});

		const comments = parseGhReviewComments(
			JSON.stringify({
				data: {
					repository: {
						pullRequest: {
							reviewThreads: {
								nodes: [
									{
										id: "T_1",
										isResolved: false,
										diffSide: "RIGHT",
										line: 14,
										startLine: 12,
										path: "src/app.ts",
										comments: {
											nodes: [
												{
													id: "C_1",
													databaseId: 501,
													author: { login: "reviewer" },
													body: "Extract helper",
													createdAt: "2026-12-01T11:00:00Z",
												},
											],
										},
									},
								],
							},
						},
					},
				},
			}),
		);
		expect(comments).toEqual([
			{
				id: "501",
				threadId: "T_1",
				author: "reviewer",
				body: "Extract helper",
				path: "src/app.ts",
				side: "new",
				startLine: 12,
				endLine: 14,
				resolved: false,
				createdAt: Date.parse("2026-12-01T11:00:00Z"),
			},
		]);
	});

	it("parses issues, counts, repo arg and errors", () => {
		expect(resolveGhIssueId("#123")).toBe("123");
		expect(
			ghRepoArg({
				host: "ghe.corp",
				owner: "org",
				name: "repo",
				fullPath: "org/repo",
				remoteUrl: "",
			}),
		).toBe("ghe.corp/org/repo");
		const repo = {
			host: "github.com",
			owner: "org",
			name: "repo",
			fullPath: "org/repo",
			remoteUrl: "",
		};
		const at = { repo, commit: "abc123", path: "src/a b.ts" };
		expect(ghFileUrl({ ...at, startLine: 4, endLine: 4 })).toBe(
			"https://github.com/org/repo/blob/abc123/src/a%20b.ts#L4",
		);
		expect(ghFileUrl({ ...at, startLine: 4, endLine: 9 })).toBe(
			"https://github.com/org/repo/blob/abc123/src/a%20b.ts#L4-L9",
		);

		const detail = parseGhIssueDetail({
			number: 7,
			title: "Bug",
			body: "Repro",
			state: "OPEN",
			assignees: [{ login: "alice" }],
			author: { login: "bob" },
			labels: [{ name: "bug" }],
			url: "https://github.com/tebben/yaa/issues/7",
			comments: [],
			createdAt: "2026-12-01T09:00:00Z",
			updatedAt: "2026-12-01T09:00:00Z",
		});
		expect(detail.key).toBe("7");
		expect(detail.assignee).toBe("alice");

		expect(
			parseGhIssueCounts(
				JSON.stringify({
					data: {
						repository: {
							open: { totalCount: 14 },
							closed: { totalCount: 99 },
						},
					},
				}),
			),
		).toEqual({ open: 14, closed: 99 });

		expect(classifyGhError("API rate limit exceeded", "").kind).toBe(
			"rate-limit",
		);
		expect(classifyGhError("gh auth login required", "").kind).toBe("auth");
		expect(classifyGhError("HTTP 404: Not Found", "").kind).toBe("not-found");
	});

	it("reads labels and logins and turns a label set into flags", () => {
		expect(
			parseGhLabels(JSON.stringify([{ name: "bug" }, { name: "ux" }])),
		).toEqual(["bug", "ux"]);
		expect(parseGhLogins("alice\nbob\n\n")).toEqual(["alice", "bob"]);
		expect(ghLabelArgs(["bug", "ux"], ["ux", "docs"])).toEqual([
			"--add-label",
			"docs",
			"--remove-label",
			"bug",
		]);
		expect(ghLabelArgs(["bug"], ["bug"])).toEqual([]);
	});
});

describe("parseGhVisibility", () => {
	it("reads gh's upper-case visibility", () => {
		expect(parseGhVisibility('{"visibility":"PUBLIC"}')).toBe("public");
		expect(parseGhVisibility('{"visibility":"INTERNAL"}')).toBe("internal");
		expect(() => parseGhVisibility('{"visibility":"SECRET"}')).toThrow();
	});
});

describe("ghReviewPayload", () => {
	it("posts the comments on the right side with a range when they span lines", () => {
		expect(
			ghReviewPayload({
				headSha: "abc",
				outcome: "requestChanges",
				body: "Summary",
				comments: [
					{ path: "a.ts", side: "new", startLine: 3, endLine: 5, body: "x" },
					{ path: "b.ts", side: "old", startLine: 2, endLine: 2, body: "y" },
				],
			}),
		).toEqual({
			commit_id: "abc",
			event: "REQUEST_CHANGES",
			body: "Summary",
			comments: [
				{
					path: "a.ts",
					body: "x",
					line: 5,
					side: "RIGHT",
					start_line: 3,
					start_side: "RIGHT",
				},
				{ path: "b.ts", body: "y", line: 2, side: "LEFT" },
			],
		});
	});
});

describe("parseGhReply", () => {
	it("reads the reply into the thread it answers", () => {
		const reply = parseGhReply(
			JSON.stringify({
				id: 7,
				user: { login: "ann" },
				body: "Done",
				path: "a.ts",
				line: 4,
				side: "RIGHT",
				created_at: "2026-01-01T00:00:00Z",
				html_url: "https://github.com/o/r/pull/1#discussion_r7",
			}),
			"T1",
		);
		expect(reply).toMatchObject({
			id: "7",
			threadId: "T1",
			author: "ann",
			side: "new",
			startLine: 4,
			endLine: 4,
		});
	});
});
