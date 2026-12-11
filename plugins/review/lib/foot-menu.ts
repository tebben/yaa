import type { ReviewView } from "@yaa/contracts/review";

// The foot's menu: what acts on the review as a whole.
export const footItems = (
	review: Pick<ReviewView, "own" | "request">,
	open: { findings: number; reviewerThreads: number },
) => [
	...(review.own && open.findings > 0
		? [{ value: "fixAll", label: "Fix all open findings…" }]
		: []),
	...(review.own && review.request
		? [{ value: "publish", label: "Publish comments…" }]
		: []),
	...(open.reviewerThreads > 0
		? [{ value: "drafts", label: "Draft replies to reviewers" }]
		: []),
	{
		value: "rereview",
		label: "Review again",
		description: "What changed since, or everything when nothing did",
	},
	{ value: "second", label: "Second opinion…" },
	{ value: "copy", label: "Copy report" },
	{ value: "rebase", label: "Rebase base" },
	{ value: "start", label: "Start again…" },
];
