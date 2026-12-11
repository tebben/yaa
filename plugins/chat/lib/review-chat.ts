// How a review's turns read in its chat: the prompt core sent for a review
// action, and the calls to the review tools (docs/spec/14-review.md, The
// review's chat).
import type { PromptReview } from "@yaa/contracts/agent-events";
import { verdictTitle } from "@yaa/contracts/review-report";

const counted = (count: number, one: string, many = `${one}s`) =>
	`${count} ${count === 1 ? one : many}`;

// What a review action's prompt asks for, in place of the message the agent
// reads.
export const reviewPromptTitle = ({ action, ids }: PromptReview): string => {
	switch (action) {
		case "start":
			return "Review this branch";
		case "rereview":
			return "Review the branch again";
		case "fix":
			return `Fix ${counted(ids.length, "finding")}`;
		case "verify":
			return `Verify ${counted(ids.length, "fix", "fixes")}`;
		case "ask":
			return "Question about a finding";
		case "draftReplies":
			return `Draft ${counted(ids.length, "reply", "replies")} to reviewers`;
	}
};

// So many of a prompt's findings are named; the rest are counted.
export const PROMPT_FINDINGS = 3;

// A call to one of the review tools as its row says it: what it did, to
// which finding or with what, and the finding it can open.
export type ReviewCall = {
	verb: string;
	subject: string | undefined;
	finding: string | undefined;
};

type Input = Readonly<Record<string, string | number | boolean>>;

const text = (value: string | number | boolean | undefined) =>
	typeof value === "string" && value !== "" ? value : undefined;

const isVerdict = (value: string): value is keyof typeof verdictTitle =>
	value in verdictTitle;

// `tool` is the agent's name for the call, which an MCP client prefixes
// with the server's; undefined for any other tool.
export const reviewCall = (
	tool: string,
	input: Input,
): ReviewCall | undefined => {
	const name = /(?:^|__)(review_[a-z_]+)$/.exec(tool)?.[1];
	const finding = text(input["id"]);
	switch (name) {
		case "review_add_finding": {
			const weight = text(input["weight"]);
			return {
				verb: weight === "must" ? "Found, must fix" : "Found",
				subject: text(input["title"]),
				finding: undefined,
			};
		}
		case "review_update_finding": {
			const state = text(input["state"]);
			return {
				verb:
					state === "resolved"
						? "Resolved"
						: state === "withdrawn"
							? "Withdrew"
							: "Changed",
				subject: finding,
				finding,
			};
		}
		case "review_reply":
			return { verb: "Replied on", subject: finding, finding };
		case "review_draft_reply":
			return { verb: "Drafted an answer to", subject: finding, finding };
		case "review_set_summary": {
			const verdict = text(input["verdict"]);
			return {
				verb: "Verdict",
				subject:
					verdict !== undefined && isVerdict(verdict)
						? verdictTitle[verdict]
						: verdict,
				finding: undefined,
			};
		}
		case "review_set_reading_order":
			return {
				verb: "Set the reading order",
				subject: undefined,
				finding: undefined,
			};
		default:
			return undefined;
	}
};
