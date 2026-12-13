import { issueTrackerProtocol } from "@yaa/contracts/issue-tracker";
import type {
	KbContributions,
	SourceKind,
	SourcePage,
	SourceTarget,
} from "@yaa/contracts/kb";
import {
	channelRef,
	messagesProtocol,
	parseChannelRef,
} from "@yaa/contracts/messages";
import type { Project } from "@yaa/contracts/projects";
import { sourceControlProtocol } from "@yaa/contracts/source-control";
import type { ConnectorsService } from "../connectors/connectors-service.ts";
import { projectSpace } from "./knowledge.ts";
import {
	changedRequests,
	issueItem,
	requestItem,
	threadItem,
} from "./source-items.ts";

// Items asked of a connector in one page.
const PAGE = 25;

type Connectors = Pick<
	ConnectorsService,
	| "resolveIssueTracker"
	| "resolveSourceControl"
	| "call"
	| "projectAnswers"
	| "ofCategory"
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
// sources plugins contribute, which their plugins fetch.
export const createKbSources = ({
	connectors,
	projects,
	contributions,
	fetchPlugin,
}: {
	connectors: Connectors;
	projects(): readonly Project[];
	contributions(): KbContributions;
	fetchPlugin(source: string, cursor: string | null): Promise<SourcePage>;
}) => {
	const issues = async (
		project: string,
		cursor: string | null,
	): Promise<SourcePage> => {
		const match = await connectors.resolveIssueTracker(project);
		if (match === null) throw new Error("The project has no issue tracker");
		const answers = connectors.projectAnswers(project, match.connector);
		const { result } = await connectors.call({
			connector: match.connector,
			method: "issues.changed",
			params: {
				repo: match.repo,
				since: since(cursor),
				limit: PAGE,
				project: answers,
			},
		});
		const changed =
			issueTrackerProtocol.requests["issues.changed"].result.parse(
				result,
			).issues;
		return {
			items: changed.map(issueItem),
			cursor: after(cursor, changed.at(-1)),
			more: changed.length === PAGE,
		};
	};

	const requests = async (
		project: string,
		cursor: string | null,
	): Promise<SourcePage> => {
		const match = await connectors.resolveSourceControl(project);
		if (match === null) {
			throw new Error("The project has no source control connector");
		}
		const { connector, repo, terms } = match;
		const { requests: listed } = sourceControlProtocol.requests[
			"sc.listRequests"
		].result.parse(
			(
				await connectors.call({
					connector,
					method: "sc.listRequests",
					params: { repo, state: "all" },
				})
			).result,
		);
		const page = changedRequests(listed, since(cursor), PAGE);
		const items = await Promise.all(
			page.requests.map(async (request) => {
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
		fetch(target: SourceTarget, cursor: string | null): Promise<SourcePage> {
			switch (target.kind) {
				case "issues":
					return issues(target.ref, cursor);
				case "requests":
					return requests(target.ref, cursor);
				case "messages":
					return messages(target.ref, cursor);
				case "plugin":
					return fetchPlugin(target.ref, cursor);
				case "folder":
					throw new Error("A folder is read by the knowledge base itself");
			}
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
