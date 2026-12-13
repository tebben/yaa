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
		"call" | "resolveSourceControl" | "resolveIssueTracker" | "cache"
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
			const match = await connectors.resolveIssueTracker(project);
			if (match === null) throw new Error("The project has no issue tracker");
			const { result } = await connectors.call({
				connector: match.connector,
				method: "issues.get",
				params: { repo: match.repo, key },
			});
			const { issue } =
				issueTrackerProtocol.requests["issues.get"].result.parse(result);
			return {
				title: issue.title,
				description: issue.description,
				url: issue.url,
			};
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
