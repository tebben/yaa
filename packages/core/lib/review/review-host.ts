import { issueTrackerProtocol } from "@yaa/contracts/issue-tracker";
import type { Project } from "@yaa/contracts/projects";
import { sourceControlProtocol } from "@yaa/contracts/source-control";
import type { ConnectorsService } from "../connectors/connectors-service.ts";
import type { ReviewHost } from "./review-ports.ts";

const requests = sourceControlProtocol.requests;
type Requests = typeof requests;

// The review's view of the project's source-control and issue-tracker
// connectors (docs/spec/04-connectors.md).
export const createReviewHost = ({
	connectors,
	project,
}: {
	connectors: Pick<
		ConnectorsService,
		"call" | "inspect" | "resolveSourceControl" | "resolveIssueTracker"
	>;
	// The worktree's project and branch.
	project(worktree: string): { project: Project; branch: string };
}): ReviewHost => {
	const sourceControl = async (worktree: string) => {
		const { project: found } = project(worktree);
		const match = await connectors.resolveSourceControl(found.id);
		if (match === null) return undefined;
		// The connector's answer, which the caller parses.
		const call = async (method: keyof Requests, params: object) =>
			(
				await connectors.call({
					connector: match.connector,
					method,
					params: { ...params, repo: match.repo },
				})
			).result;
		return { match, call };
	};
	const needed = async (worktree: string) => {
		const found = await sourceControl(worktree);
		if (found === undefined) {
			throw new Error("The project has no source-control connector");
		}
		return found;
	};

	return {
		async request(worktree) {
			const found = await sourceControl(worktree);
			if (found === undefined) return null;
			const { branch } = project(worktree);
			const { request } = requests["sc.getRequest"].result.parse(
				await found.call("sc.getRequest", { branch }),
			);
			if (request === null) return null;
			const report = await connectors.inspect(found.match.connector);
			const account =
				report.state === "connected"
					? (report.hosts?.find(({ host }) => host === found.match.repo.host)
							?.account ?? report.account)
					: undefined;
			return {
				request,
				term: found.match.terms.singular,
				fork:
					request.sourceRepo !== undefined &&
					request.sourceRepo !== found.match.repo.fullPath,
				account,
			};
		},
		async issue(worktree, key) {
			const match = await connectors.resolveIssueTracker(
				project(worktree).project.id,
			);
			if (match === null) {
				throw new Error("The project has no issue tracker");
			}
			const { result } = await connectors.call({
				connector: match.connector,
				method: "issues.get",
				params: { repo: match.repo, key },
			});
			return issueTrackerProtocol.requests["issues.get"].result.parse(result)
				.issue;
		},
		async submit(worktree, review) {
			return requests["sc.submitReview"].result.parse(
				await (await needed(worktree)).call("sc.submitReview", review),
			);
		},
		async reply(worktree, reply) {
			return requests["sc.replyToThread"].result.parse(
				await (await needed(worktree)).call("sc.replyToThread", reply),
			).comment;
		},
		async comments(worktree, number) {
			return requests["sc.getReviewComments"].result.parse(
				await (await needed(worktree)).call("sc.getReviewComments", {
					number,
				}),
			).comments;
		},
	};
};
