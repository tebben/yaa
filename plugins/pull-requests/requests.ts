import { checksShort } from "@yaa/contracts/change-requests";
import type {
	ChangeRequest,
	ChangeRequestState,
} from "@yaa/contracts/source-control";

// A request's state as its pill says it.
export const stateWords: Record<ChangeRequestState, string> = {
	open: "Open",
	draft: "Draft",
	merged: "Merged",
	closed: "Closed",
};

// What the request panel's header says while it is folded: the request, its
// state and checks, such as "#362 Draft · checks 4/4"; that the branch has
// nothing to request yet when `empty`, or that it has no request. Nothing
// while the request is being read.
export const requestSummary = (
	request:
		| Pick<ChangeRequest, "number" | "state" | "checks">
		| null
		| undefined,
	empty: boolean,
	singular: string,
): string | undefined => {
	if (request === undefined) return undefined;
	if (request === null) {
		return empty ? "No commits to request yet" : `No ${singular} yet`;
	}
	const checks = checksShort(request.checks);
	return `#${request.number} ${stateWords[request.state]}${checks === "" ? "" : ` · checks ${checks}`}`;
};

// Whether the text the user typed names the request: by its number, title,
// author or branch, ignoring case.
export const matchesRequest = (
	request: Pick<ChangeRequest, "number" | "title" | "author" | "sourceBranch">,
	query: string,
): boolean => {
	const text = query.trim().toLowerCase();
	return (
		text === "" ||
		[`#${request.number}`, request.title, request.author, request.sourceBranch]
			.join("\n")
			.toLowerCase()
			.includes(text)
	);
};
