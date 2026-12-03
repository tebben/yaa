import type { annotationRequests } from "@yaa/contracts/annotations";
import type { CoreProtocol } from "@yaa/contracts/core-protocol";
import type { Handlers } from "@yaa/contracts/server";
import type { Annotations } from "./annotations.ts";

export const createAnnotationRequests = (
	annotations: Annotations,
): Pick<Handlers<CoreProtocol>, keyof typeof annotationRequests> => ({
	"annotations.list": async ({ worktree }) => ({
		annotations: await annotations.list(worktree),
	}),
	"annotations.add": async ({ worktree, draft }) => {
		const { id } = await annotations.add(worktree, draft);
		return { id };
	},
	"annotations.update": async ({ worktree, id, change }) => {
		await annotations.update(worktree, id, change);
		return {};
	},
	"annotations.remove": async ({ worktree, id }) => {
		await annotations.remove(worktree, id);
		return {};
	},
	"annotations.send": async ({ worktree }) => {
		await annotations.send(worktree);
		return {};
	},
});
