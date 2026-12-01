// The change requests of the worktrees, as the app shows them: the left
// menu's badges and the offer to finish a merged worktree
// (docs/spec/06-git-review-pr.md).
export { default as FinishOffer } from "./FinishOffer.svelte";
export {
	createRequests,
	type MergedOffer,
	type RequestsController,
} from "./requests.svelte.ts";
