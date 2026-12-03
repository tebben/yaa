import {
	type IssueDetail,
	issueTrackerProtocol,
} from "@yaa/contracts/issue-tracker";
import type { CoreConnection } from "../core-connection.ts";
import { createConnectorAccess } from "../plugins/index.ts";

// An issue as typed: a number or key, which the project's tracker resolves
// and reads (docs/spec/04-connectors.md).
export type IssueLookup = (
	project: string,
	input: string,
) => Promise<{ issue: IssueDetail; tracker: string }>;

export const createIssueLookup = (core: CoreConnection): IssueLookup => {
	const access = createConnectorAccess({
		core,
		track: (disposable) => disposable,
	});
	return async (project, input) => {
		const match = await access.issueTrackerFor(project);
		if (match === undefined) {
			throw new Error(
				"The project has no issue tracker: choose one in its overview",
			);
		}
		const tracker = access.client(match.connector, issueTrackerProtocol);
		const { key } = await tracker.request("issues.resolveId", {
			input,
			prefix: "",
		});
		const { issue } = await tracker.request("issues.get", {
			repo: match.repo,
			key,
		});
		return { issue, tracker: match.connector };
	};
};
