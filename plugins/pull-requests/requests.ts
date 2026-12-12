import type { ChangeRequest } from "@yaa/contracts/source-control";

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
