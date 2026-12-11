import type { DeleteCheck, WorktreeRequest } from "@yaa/contracts/projects";

// What the Archive or delete dialog says of a worktree, and which choice it
// suggests (docs/spec/02-worktrees.md, Archive and delete).

export type Ending = "archive" | "delete";

export type EndFacts = {
	branch: string;
	defaultBranch: string;
	archived: boolean;
	// An agent's turn or the worktree's steps are at work.
	running: boolean;
	request: WorktreeRequest | undefined;
	// The SSH host the worktree's folder is on; none for this computer.
	host: string | undefined;
	// What deleting would lose: none while core checks, or why it could not
	// tell.
	check: DeleteCheck | { problem: string } | undefined;
};

export type ChipTone = "done" | "running" | "muted";

export type EndChip = { tone: ChipTone; text: string };

// One thing deleting takes away; a `loss` is work that is nowhere else.
export type DeleteItem = {
	kind: "loss" | "files" | "chats" | "branch";
	text: string;
};

export type DeleteCard =
	| { kind: "checking" }
	| { kind: "failed"; problem: string }
	| {
			kind: "ready";
			// Deleting loses work: it takes Shift D, not D.
			lossy: boolean;
			heading: string;
			items: readonly DeleteItem[];
			note: string;
	  };

export type EndChoices = {
	title: string;
	chips: readonly EndChip[];
	// An archived worktree can only be deleted.
	archive: boolean;
	delete: DeleteCard;
	suggested: Ending;
};

const count = (n: number, one: string, many: string) =>
	`${n} ${n === 1 ? one : many}`;

const isOpen = (request: WorktreeRequest | undefined) =>
	request?.state === "open" || request?.state === "draft";

const requestChip = (
	request: WorktreeRequest | undefined,
	defaultBranch: string,
): EndChip[] => {
	switch (request?.state) {
		case undefined:
			return [];
		case "merged":
			return [
				{
					tone: "done",
					text: `Merged into ${defaultBranch} (#${request.number})`,
				},
			];
		case "open":
			return [{ tone: "running", text: `#${request.number} open` }];
		case "draft":
			return [{ tone: "running", text: `#${request.number} draft` }];
		case "closed":
			return [{ tone: "muted", text: `#${request.number} closed` }];
	}
};

const deleteCard = (facts: EndFacts): DeleteCard => {
	const { check } = facts;
	if (check === undefined) return { kind: "checking" };
	if ("problem" in check) return { kind: "failed", problem: check.problem };
	const remote = check.remoteBranch?.split("/")[0];
	const here = facts.host ?? "this computer";
	const items: DeleteItem[] = [
		...(check.changes > 0
			? [
					{
						kind: "loss" as const,
						text: count(
							check.changes,
							"uncommitted change",
							"uncommitted changes",
						),
					},
				]
			: []),
		...(check.unpushed > 0
			? [
					{
						kind: "loss" as const,
						text: count(check.unpushed, "unpushed commit", "unpushed commits"),
					},
				]
			: []),
		{
			kind: "files",
			text: check.folder
				? "The worktree's files"
				: "Its record; the folder is gone already",
		},
		...(check.chats > 0
			? [{ kind: "chats" as const, text: count(check.chats, "chat", "chats") }]
			: []),
		{
			kind: "branch",
			text:
				check.merged !== null && remote !== undefined
					? `Branch, here and on ${remote}`
					: `Branch on ${here}`,
		},
	];
	const { request } = facts;
	const kept =
		check.merged !== null
			? [`Commits are in ${facts.defaultBranch} via #${check.merged}.`]
			: request !== undefined && isOpen(request)
				? [
						`#${request.number} and its branch on ${remote ?? "the remote"} stay; check it out again from Pull requests.`,
					]
				: [];
	return {
		kind: "ready",
		lossy: check.changes > 0 || check.unpushed > 0,
		heading:
			facts.host === undefined ? "Deletes" : `Deletes from ${facts.host}`,
		items,
		note: [...kept, "Can't be undone."].join(" "),
	};
};

// Delete is suggested only when it loses nothing and nothing is under way:
// no work at risk, no agent or step at work and no open request.
const suggestion = (facts: EndFacts, card: DeleteCard): Ending => {
	if (facts.archived) return "delete";
	if (card.kind !== "ready" || card.lossy) return "archive";
	return facts.running || isOpen(facts.request) ? "archive" : "delete";
};

export const endChoices = (facts: EndFacts): EndChoices => {
	const card = deleteCard(facts);
	return {
		title: facts.archived
			? `Delete ${facts.branch}?`
			: `Archive or delete ${facts.branch}?`,
		chips: [
			...requestChip(facts.request, facts.defaultBranch),
			...(facts.running && !facts.archived
				? [{ tone: "running" as const, text: "Running, stops now" }]
				: []),
		],
		archive: !facts.archived,
		delete: card,
		suggested: suggestion(facts, card),
	};
};

// The choice a key makes: A archives, D deletes, and Shift D deletes when
// that loses work. Other keys, and modifiers other than Shift, make none.
export const choiceForKey = (
	choices: EndChoices,
	key: {
		key: string;
		shiftKey: boolean;
		ctrlKey: boolean;
		altKey: boolean;
		metaKey: boolean;
	},
): Ending | undefined => {
	if (key.ctrlKey || key.altKey || key.metaKey) return undefined;
	const letter = key.key.toLowerCase();
	if (letter === "a" && !key.shiftKey && choices.archive) return "archive";
	if (letter !== "d" || choices.delete.kind !== "ready") return undefined;
	return key.shiftKey || !choices.delete.lossy ? "delete" : undefined;
};
