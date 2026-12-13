import { issueTrackerProtocol } from "@yaa/contracts/issue-tracker";
import { sourceControlProtocol } from "@yaa/contracts/source-control";
import type { ConnectorsService } from "../connectors/connectors-service.ts";
import type { WorkflowSourceControl } from "./workflow-ports.ts";

const requests = sourceControlProtocol.requests;

// A run's view of its project's source-control and issue-tracker connectors
// (docs/spec/04-connectors.md).
export const createWorkflowHost = ({
	connectors,
}: {
	connectors: Pick<
		ConnectorsService,
		| "call"
		| "resolveSourceControl"
		| "resolveIssueTracker"
		| "cache"
		| "projectAnswers"
	>;
}): WorkflowSourceControl => {
	const sourceControl = async (project: string) => {
		const match = await connectors.resolveSourceControl(project);
		if (match === null) {
			throw new Error("The project has no source-control connector");
		}
		return {
			match,
			call: async (method: keyof typeof requests, params: object) =>
				(
					await connectors.call({
						connector: match.connector,
						method,
						params: { ...params, repo: match.repo },
					})
				).result,
		};
	};
	const tracker = async (project: string) => {
		const match = await connectors.resolveIssueTracker(project);
		if (match === null) throw new Error("The project has no issue tracker");
		return {
			connector: match.connector,
			call: async (
				method: keyof typeof issueTrackerProtocol.requests,
				params: object,
			) =>
				(
					await connectors.call({
						connector: match.connector,
						method,
						params: { ...params, repo: match.repo },
					})
				).result,
		};
	};
	return {
		async request(project, by) {
			const { call } = await sourceControl(project);
			return requests["sc.getRequest"].result.parse(
				await call("sc.getRequest", by),
			).request;
		},
		async create(project, request) {
			const { call } = await sourceControl(project);
			return requests["sc.createRequest"].result.parse(
				await call("sc.createRequest", request),
			).request;
		},
		async jobLog(project, number, job) {
			const { call } = await sourceControl(project);
			return requests["sc.getJobLog"].result.parse(
				await call("sc.getJobLog", { number, jobId: job }),
			).log;
		},
		async issue(project, key) {
			const { connector, call } = await tracker(project);
			const { issue } = issueTrackerProtocol.requests[
				"issues.get"
			].result.parse(await call("issues.get", { key }));
			return {
				tracker: connector,
				key: issue.key,
				title: issue.title,
				description: issue.description,
				state: issue.state,
				url: issue.url,
				labels: issue.labels,
				assignee: issue.assignee,
				comments: issue.comments.map(({ author, body }) => ({ author, body })),
			};
		},
		async comment(project, key, body) {
			const { call } = await tracker(project);
			const { comment } = issueTrackerProtocol.requests[
				"issues.comment"
			].result.parse(await call("issues.comment", { key, body }));
			return { url: comment.url ?? "" };
		},
		async assigned(project) {
			const { connector, call } = await tracker(project);
			const { issues } = issueTrackerProtocol.requests[
				"issues.assigned"
			].result.parse(
				await call("issues.assigned", {
					project: connectors.projectAnswers(project, connector),
				}),
			);
			return issues.map(({ key, title, url }) => ({
				tracker: connector,
				key,
				title,
				url,
			}));
		},
		async move(project, key, to) {
			const { call } = await tracker(project);
			const { issue } = issueTrackerProtocol.requests[
				"issues.move"
			].result.parse(await call("issues.move", { key, to }));
			return issue.state;
		},
		refresh(project) {
			void Promise.all([
				connectors.resolveSourceControl(project).catch(() => null),
				connectors.resolveIssueTracker(project).catch(() => null),
			]).then((matches) => {
				for (const match of matches) {
					if (match === null) continue;
					connectors.cache.invalidate({
						connector: match.connector,
						repository: match.repo.fullPath,
					});
				}
			});
		},
	};
};
