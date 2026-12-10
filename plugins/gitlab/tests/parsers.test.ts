import { describe, expect, it } from "vitest";
import {
	classifyGlabError,
	glabBulkPublish,
	glabDraftNote,
	glabFileUrl,
	glabRepoArg,
	parseGlabAuthStatus,
	parseGlabDiscussions,
	parseGlabIssueCounts,
	parseGlabIssueDetail,
	parseGlabLabels,
	parseGlabMergeRequest,
	parseGlabPipelineJobs,
	parseGlabReply,
	parseGlabUsernames,
	parseGlabVersion,
	parseGlabVisibility,
	recordedOutcome,
	resolveGlabIssueId,
} from "../parsers.ts";

describe("parseGlabVisibility", () => {
	it("reads the project's visibility", () => {
		expect(parseGlabVisibility('{"id":1,"visibility":"internal"}')).toBe(
			"internal",
		);
		expect(() => parseGlabVisibility('{"id":1}')).toThrow();
	});
});

describe("gitlab parsers", () => {
	it("parses version, auth status with self-hosted hosts and signed-out token_source none", () => {
		expect(parseGlabVersion("glab 1.133.0 ()\n")).toBe("1.133.0");

		expect(
			parseGlabAuthStatus(
				JSON.stringify({
					hosts: [
						{
							host: "gitlab.com",
							state: "error",
							error: "network failed",
							token_source: "none",
						},
					],
				}),
				"",
			),
		).toEqual({
			state: "signed-out",
			how: "Sign in with `glab auth login` in a terminal.",
		});

		expect(
			parseGlabAuthStatus(
				JSON.stringify({
					hosts: [
						{
							host: "gitlab.corp.local",
							state: "success",
							token_source: "keyring",
							user: "alice",
						},
						{
							host: "gitlab.com",
							state: "error",
							error: "401 Unauthorized",
							token_source: "GITLAB_TOKEN",
						},
					],
				}),
				"",
			),
		).toEqual({
			state: "connected",
			account: "alice",
			hosts: [
				{ host: "gitlab.corp.local", account: "alice", state: "connected" },
				{
					host: "gitlab.com",
					state: "error",
					problem: "401 Unauthorized",
				},
			],
		});
	});

	it("parses merge request, CI jobs, approvals and diff discussions", () => {
		const jobs = parseGlabPipelineJobs({
			jobs: [
				{
					id: 88,
					name: "rspec",
					stage: "test",
					status: "failed",
					duration: 19.4,
					web_url: "https://gitlab.com/group/sub/repo/-/jobs/88",
				},
			],
		});
		const mr = parseGlabMergeRequest(
			{
				iid: 15,
				title: "Add GitLab connector",
				description: "MR description",
				state: "opened",
				draft: false,
				web_url: "https://gitlab.com/group/sub/repo/-/merge_requests/15",
				author: { username: "bob" },
				source_branch: "feat/gl",
				target_branch: "main",
				diff_refs: { head_sha: "def456" },
				detailed_merge_status: "mergeable",
				created_at: "2026-12-01T08:00:00Z",
				updated_at: "2026-12-01T09:00:00Z",
			},
			{ jobs, approvals: { approved: true, approved_by: [{}] } },
		);
		expect(mr.number).toBe(15);
		expect(mr.reviewState).toBe("approved");
		expect(mr.canMerge).toBe(true);
		expect(mr.checks[0]).toMatchObject({
			id: "88",
			name: "rspec",
			workflow: "test",
			status: "failed",
			durationSeconds: 19,
			hasLog: true,
		});

		const comments = parseGlabDiscussions(
			JSON.stringify([
				{
					id: "disc-1",
					notes: [
						{
							id: 1,
							system: true,
							body: "changed branch",
							created_at: "2026-12-01T08:00:00Z",
						},
						{
							id: 2,
							system: false,
							author: { username: "carol" },
							body: "Handle nil",
							created_at: "2026-12-01T08:30:00Z",
							resolved: false,
							position: {
								old_path: "lib/a.ts",
								new_path: "lib/a.ts",
								old_line: 9,
								new_line: null,
							},
						},
					],
				},
			]),
		);
		expect(comments).toEqual([
			{
				id: "2",
				threadId: "disc-1",
				author: "carol",
				body: "Handle nil",
				path: "lib/a.ts",
				side: "old",
				startLine: 9,
				endLine: 9,
				resolved: false,
				createdAt: Date.parse("2026-12-01T08:30:00Z"),
			},
		]);
	});

	it("parses issues, statistics, self-hosted repo arg and error classes", () => {
		expect(resolveGlabIssueId("#77")).toBe("77");
		expect(
			glabRepoArg({
				host: "gitlab.corp.local",
				owner: "team/sub",
				name: "app",
				fullPath: "team/sub/app",
				remoteUrl: "",
			}),
		).toBe("https://gitlab.corp.local/team/sub/app");
		const repo = {
			host: "gitlab.corp.local",
			owner: "team/sub",
			name: "app",
			fullPath: "team/sub/app",
			remoteUrl: "",
		};
		const at = { repo, commit: "abc123", path: "src/a.ts" };
		expect(glabFileUrl({ ...at, startLine: 4, endLine: 4 })).toBe(
			"https://gitlab.corp.local/team/sub/app/-/blob/abc123/src/a.ts#L4",
		);
		expect(glabFileUrl({ ...at, startLine: 4, endLine: 9 })).toBe(
			"https://gitlab.corp.local/team/sub/app/-/blob/abc123/src/a.ts#L4-9",
		);

		const detail = parseGlabIssueDetail(
			{
				iid: 3,
				title: "Fix pipeline",
				description: "Details",
				state: "opened",
				assignees: [{ username: "alice" }],
				author: { username: "bob" },
				labels: ["ci"],
				web_url: "https://gitlab.com/team/app/-/issues/3",
				created_at: "2026-12-01T07:00:00Z",
				updated_at: "2026-12-01T08:00:00Z",
			},
			JSON.stringify([
				{
					id: 1,
					system: true,
					body: "assigned",
					created_at: "2026-12-01T07:10:00Z",
				},
				{
					id: 2,
					author: { username: "alice" },
					body: "Working on it",
					created_at: "2026-12-01T07:20:00Z",
				},
			]),
		);
		expect(detail.comments).toHaveLength(1);
		expect(detail.comments[0]?.body).toBe("Working on it");

		expect(
			parseGlabIssueCounts(
				JSON.stringify({ statistics: { counts: { opened: 5, closed: 12 } } }),
			),
		).toEqual({ open: 5, closed: 12 });

		expect(
			parseGlabLabels(JSON.stringify([{ id: 1, name: "bug", color: "#f00" }])),
		).toEqual(["bug"]);
		expect(
			parseGlabUsernames(
				JSON.stringify([{ id: 2, username: "ann", name: "Ann Visser" }]),
			),
		).toEqual(["ann"]);

		expect(classifyGlabError("HTTP 429 Too Many Requests", "").kind).toBe(
			"rate-limit",
		);
		expect(classifyGlabError("401 Unauthorized", "").kind).toBe("auth");
		expect(classifyGlabError("404 Not Found", "").kind).toBe("not-found");
	});
});

describe("glabDraftNote", () => {
	it("places a comment on the last line of its range, on its side", () => {
		const refs = { base_sha: "b", start_sha: "s", head_sha: "h" };
		expect(
			glabDraftNote(
				{ path: "a.ts", side: "old", startLine: 2, endLine: 4, body: "x" },
				refs,
			),
		).toEqual({
			note: "x",
			position: {
				position_type: "text",
				base_sha: "b",
				start_sha: "s",
				head_sha: "h",
				old_path: "a.ts",
				new_path: "a.ts",
				old_line: 4,
			},
		});
	});
});

describe("glabBulkPublish", () => {
	it("asks for changes through the reviewer state, with the summary", () => {
		expect(glabBulkPublish("requestChanges", "Fix it")).toEqual({
			note: "Fix it",
			reviewer_state: "requested_changes",
		});
		expect(glabBulkPublish("approve", " ")).toEqual({});
	});
});

describe("recordedOutcome", () => {
	const reviewers = (state: string) =>
		JSON.stringify([
			{ user: { username: "ann" }, state: "reviewed" },
			{ user: { username: "me" }, state },
		]);
	it("reads whether GitLab kept the request for changes", () => {
		expect(recordedOutcome(reviewers("requested_changes"), "me")).toBe(
			"requestChanges",
		);
		expect(recordedOutcome(reviewers("reviewed"), "me")).toBe("comment");
	});
});

describe("parseGlabReply", () => {
	it("reads the note into its discussion", () => {
		const place = {
			path: "a.ts",
			side: "new",
			startLine: 1,
			endLine: 1,
		} as const;
		expect(
			parseGlabReply(
				JSON.stringify({
					id: 9,
					author: { username: "ann" },
					body: "ok",
					created_at: "2026-01-01T00:00:00Z",
				}),
				"D1",
				place,
			),
		).toMatchObject({ id: "9", threadId: "D1", author: "ann", body: "ok" });
	});
});
