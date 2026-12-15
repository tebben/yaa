import { filesProtocol, parseFolderRef } from "@yaa/contracts/files";
import { issueTrackerProtocol } from "@yaa/contracts/issue-tracker";
import type {
	KbContributions,
	SourceFilter,
	SourceKind,
	SourcePage,
	SourcePreview,
	SourceTarget,
} from "@yaa/contracts/kb";
import {
	channelRef,
	messagesProtocol,
	parseChannelRef,
} from "@yaa/contracts/messages";
import type { Project } from "@yaa/contracts/projects";
import { sourceControlProtocol } from "@yaa/contracts/source-control";
import type * as z from "zod";
import type { ConnectorsService } from "../connectors/connectors-service.ts";
import { projectSpace } from "./knowledge.ts";
import {
	changedRequests,
	issueItem,
	issueState,
	keeps,
	requestItem,
	requestState,
	startOf,
	threadItem,
} from "./source-items.ts";

// Items asked of a connector in one page.
const PAGE = 25;
// A preview reads at most this many issues, in pages of the most a tracker
// gives at once, and shows the first few it keeps.
const PREVIEW_ISSUES = 1000;
const PREVIEW_PAGE = 100;
const SAMPLE = 5;

type Connectors = Pick<
	ConnectorsService,
	| "resolveIssueTracker"
	| "resolveSourceControl"
	| "call"
	| "projectAnswers"
	| "ofCategory"
	| "inspect"
>;

const option = (kind: SourceKind, ref: string, name: string) => ({
	kind,
	ref,
	name,
});

const since = (cursor: string | null) =>
	cursor === null ? null : Number(cursor);

// The cursor after a page: when its last item changed, else where it was.
const after = (
	cursor: string | null,
	last: { updatedAt: number } | undefined,
) => (last === undefined ? cursor : String(last.updatedAt));

// The sources other than folders (docs/spec/16-knowledge-base.md, Sources):
// a project's issues and change requests through its connectors, and the
// sources plugins contribute, which their plugins fetch. Issues and change
// requests are read as the source's filter says.
export const createKbSources = ({
	connectors,
	projects,
	contributions,
	fetchPlugin,
	now = Date.now,
}: {
	connectors: Connectors;
	projects(): readonly Project[];
	contributions(): KbContributions;
	fetchPlugin(source: string, cursor: string | null): Promise<SourcePage>;
	now?: () => number;
}) => {
	// The project's issues changed since then, a page of at most `limit`.
	const changedIssues = async (
		project: string,
		from: number | null,
		limit: number,
	) => {
		const match = await connectors.resolveIssueTracker(project);
		if (match === null) throw new Error("The project has no issue tracker");
		const { result } = await connectors.call({
			connector: match.connector,
			method: "issues.changed",
			params: {
				repo: match.repo,
				since: from,
				limit,
				project: connectors.projectAnswers(project, match.connector),
			},
		});
		return issueTrackerProtocol.requests["issues.changed"].result.parse(result)
			.issues;
	};

	const issues = async (
		project: string,
		cursor: string | null,
		filter: SourceFilter,
	): Promise<SourcePage> => {
		const changed = await changedIssues(
			project,
			startOf(filter, since(cursor), now()),
			PAGE,
		);
		return {
			items: changed
				.filter((issue) =>
					keeps(filter, issueState(issue), issue.updatedAt, now()),
				)
				.map((issue) => issueItem(issue, filter)),
			cursor: after(cursor, changed.at(-1)),
			more: changed.length === PAGE,
		};
	};

	// The project's change requests, open and settled, with its source
	// control connector.
	const listRequests = async (project: string) => {
		const match = await connectors.resolveSourceControl(project);
		if (match === null) {
			throw new Error("The project has no source control connector");
		}
		const { requests: listed } = sourceControlProtocol.requests[
			"sc.listRequests"
		].result.parse(
			(
				await connectors.call({
					connector: match.connector,
					method: "sc.listRequests",
					params: { repo: match.repo, state: "all" },
				})
			).result,
		);
		return { match, listed };
	};

	const requests = async (
		project: string,
		cursor: string | null,
		filter: SourceFilter,
	): Promise<SourcePage> => {
		const {
			match: { connector, repo, terms },
			listed,
		} = await listRequests(project);
		const page = changedRequests(
			listed.filter((request) =>
				keeps(filter, requestState(request), request.updatedAt, now()),
			),
			startOf(filter, since(cursor), now()),
			PAGE,
		);
		const items = await Promise.all(
			page.requests.map(async (request) => {
				if (!filter.comments) return requestItem(request, [], terms);
				const { comments } = sourceControlProtocol.requests[
					"sc.getReviewComments"
				].result.parse(
					(
						await connectors.call({
							connector,
							method: "sc.getReviewComments",
							params: { repo, number: request.number },
						})
					).result,
				);
				return requestItem(request, comments, terms);
			}),
		);
		return {
			items,
			cursor: after(cursor, page.requests.at(-1)),
			more: page.more,
		};
	};

	// Every issue of the project, up to the preview's limit.
	const allIssues = async (project: string) => {
		const found: Awaited<ReturnType<typeof changedIssues>> = [];
		let from: number | null = null;
		for (;;) {
			const page = await changedIssues(project, from, PREVIEW_PAGE);
			found.push(...page);
			const last = page.at(-1);
			if (
				page.length < PREVIEW_PAGE ||
				found.length >= PREVIEW_ISSUES ||
				last === undefined ||
				last.updatedAt === from
			) {
				return found;
			}
			from = last.updatedAt;
		}
	};

	const preview = <T>(
		all: readonly T[],
		kept: (item: T) => boolean,
		sample: (item: T) => {
			title: string;
			state: string | null;
			changedAt: number | null;
		},
	): SourcePreview => {
		const shown = all.filter(kept).map(sample);
		return {
			count: shown.length,
			total: all.length,
			sample: shown
				.toSorted((a, b) => (b.changedAt ?? 0) - (a.changedAt ?? 0))
				.slice(0, SAMPLE),
		};
	};

	// A channel's threads changed since the cursor, the connector's own.
	const messages = async (
		ref: string,
		cursor: string | null,
	): Promise<SourcePage> => {
		const { connector, channel } = parseChannelRef(ref);
		const page = messagesProtocol.requests["messages.threads"].result.parse(
			(
				await connectors.call({
					connector,
					method: "messages.threads",
					params: { channel, cursor, limit: PAGE, recent: false },
				})
			).result,
		);
		return {
			items: page.threads.map(threadItem),
			cursor: page.cursor,
			more: page.more,
		};
	};

	// What a files connector answers, as its protocol says.
	const filesCall = async (
		connector: string,
		method: keyof typeof filesProtocol.requests,
		params: unknown,
	) => (await connectors.call({ connector, method, params })).result;
	const { requests: drive } = filesProtocol;

	// A drive folder's files, read and settled through its connector.
	const files = {
		connectors: () =>
			Promise.all(
				connectors.ofCategory("files").map(async ({ id, title }) => ({
					id,
					title,
					signedIn: (await connectors.inspect(id)).state === "connected",
				})),
			),
		folders: async (connector: string) =>
			drive["files.folders"].result.parse(
				await filesCall(connector, "files.folders", {}),
			),
		async list(ref: string, subfolders: boolean) {
			const { connector, folder } = parseFolderRef(ref);
			return drive["files.list"].result.parse(
				await filesCall(connector, "files.list", { folder, subfolders }),
			);
		},
		read: async (ref: string, path: string) =>
			drive["files.read"].result.parse(
				await filesCall(parseFolderRef(ref).connector, "files.read", { path }),
			),
		settle: async ({
			ref,
			...params
		}: z.infer<(typeof drive)["files.settle"]["params"]> & { ref: string }) =>
			drive["files.settle"].result.parse(
				await filesCall(parseFolderRef(ref).connector, "files.settle", params),
			),
	};

	// The channels of every messages connector that can list them now.
	const channels = async () => {
		const found = await Promise.all(
			connectors.ofCategory("messages").map(async ({ id, title }) => {
				try {
					const { channels: listed } = messagesProtocol.requests[
						"messages.channels"
					].result.parse(
						(
							await connectors.call({
								connector: id,
								method: "messages.channels",
								params: {},
							})
						).result,
					);
					return listed.map((channel) =>
						option(
							"messages",
							channelRef(id, channel.id),
							`${title}: ${channel.name}`,
						),
					);
				} catch {
					return [];
				}
			}),
		);
		return found.flat();
	};

	return {
		files,
		fetch(
			target: SourceTarget,
			cursor: string | null,
			filter: SourceFilter,
		): Promise<SourcePage> {
			switch (target.kind) {
				case "issues":
					return issues(target.ref, cursor, filter);
				case "requests":
					return requests(target.ref, cursor, filter);
				case "messages":
					return messages(target.ref, cursor);
				case "plugin":
					return fetchPlugin(target.ref, cursor);
				case "folder":
				case "files":
					throw new Error("A folder is read by the knowledge base itself");
			}
		},
		// What following issues or change requests with this filter would
		// add now; null for other sources, which cannot tell ahead.
		async preview(
			target: SourceTarget,
			filter: SourceFilter,
		): Promise<SourcePreview> {
			if (target.kind === "issues") {
				// An issue that moved since the last page may come twice.
				const unique = [
					...new Map(
						(await allIssues(target.ref)).map((issue) => [issue.key, issue]),
					).values(),
				];
				return preview(
					unique,
					(issue) => keeps(filter, issueState(issue), issue.updatedAt, now()),
					(issue) => ({
						title: issueItem(issue, filter).title,
						state: issue.state,
						changedAt: issue.updatedAt,
					}),
				);
			}
			if (target.kind === "requests") {
				const {
					match: { terms },
					listed,
				} = await listRequests(target.ref);
				return preview(
					listed,
					(request) =>
						keeps(filter, requestState(request), request.updatedAt, now()),
					(request) => ({
						title: `${terms.short} ${request.number} ${request.title}`,
						state: request.state,
						changedAt: request.updatedAt,
					}),
				);
			}
			return null;
		},
		// What a space can follow besides folders: the issues and change
		// requests of its project, or of every project for another space, the
		// channels of messages connectors that are signed in, and the sources
		// plugins contribute.
		async options(space: string) {
			const listed = projects().filter(
				(project) =>
					!space.startsWith("project:") || projectSpace(project.id) === space,
			);
			const found = await Promise.all(
				listed.map(async (project) => {
					const [tracker, control] = await Promise.all([
						connectors.resolveIssueTracker(project.id).catch(() => null),
						connectors.resolveSourceControl(project.id).catch(() => null),
					]);
					const plural = control?.terms.plural ?? "";
					return [
						...(tracker === null
							? []
							: [option("issues", project.id, `Issues of ${project.name}`)]),
						...(control === null
							? []
							: [
									option(
										"requests",
										project.id,
										`${plural.charAt(0).toUpperCase()}${plural.slice(1)} of ${project.name}`,
									),
								]),
					];
				}),
			);
			return [
				...found.flat(),
				...(await channels()),
				...contributions().sources.map(({ id, title }) =>
					option("plugin", id, title),
				),
			];
		},
	};
};

export type KbSources = ReturnType<typeof createKbSources>;
