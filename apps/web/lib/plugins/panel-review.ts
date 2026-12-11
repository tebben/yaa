import type { Disposable } from "@yaa/contracts/protocol";
import type { PanelReview } from "@yaa/plugin-api/ui";
import type { CoreConnection } from "../core-connection.ts";

type PanelReviewOptions = {
	core: CoreConnection;
	worktree: string;
	// Disposes what the panel leaves registered when it closes.
	track(disposable: Disposable): Disposable;
};

// One panel's access to its worktree's review.
export const createPanelReview = ({
	core: { client, onRestart },
	worktree,
	track,
}: PanelReviewOptions): PanelReview => ({
	watch(listener, failed) {
		// A change that arrives before the first answer is newer than it.
		let changed = false;
		let disposed = false;
		const live = client.subscribe("review.changed", (next) => {
			if (next.worktree !== worktree) return;
			changed = true;
			listener(next.review);
		});
		const read = () =>
			client.request("review.get", { worktree }).then(
				({ review }) => {
					if (!disposed && !changed) listener(review);
				},
				(reason: unknown) => {
					if (!disposed) failed(reason);
				},
			);
		const restart = onRestart(() => {
			changed = false;
			void read();
		});
		void read();
		return track({
			dispose() {
				disposed = true;
				live.dispose();
				restart.dispose();
			},
		});
	},
	prepare: () => client.request("review.prepare", { worktree }),
	async start({ provider, references, focus, skill, config }) {
		await client.request("review.start", {
			worktree,
			provider,
			references: [...references],
			...(focus === undefined ? {} : { focus }),
			skill,
			...(config === undefined ? {} : { config }),
		});
	},
	async addReference(reference) {
		await client.request("review.reference", { worktree, reference });
	},
	async ask(id, text) {
		await client.request("review.ask", {
			worktree,
			id,
			...(text === undefined ? {} : { text }),
		});
	},
	async fix(ids, note) {
		await client.request("review.fix", {
			worktree,
			ids: [...ids],
			...(note === undefined ? {} : { note }),
		});
	},
	async verify(ids) {
		await client.request("review.verify", { worktree, ids: [...ids] });
	},
	async rereview() {
		await client.request("review.rereview", { worktree });
	},
	async cancelQueued(id) {
		await client.request("review.cancelQueued", { worktree, id });
	},
	async rebase() {
		await client.request("review.rebase", { worktree });
	},
	plan: (ids) => client.request("review.plan", { worktree, ids: [...ids] }),
	async generateSummary(ids) {
		return (
			await client.request("review.generateSummary", {
				worktree,
				ids: [...ids],
			})
		).text;
	},
	publish: (ids, verdict, body) =>
		client.request("review.publish", {
			worktree,
			ids: [...ids],
			verdict,
			body,
		}),
	async replyToHost(id, text) {
		await client.request("review.replyToHost", { worktree, id, text });
	},
	async draftReplies(ids) {
		await client.request("review.draftReplies", { worktree, ids: [...ids] });
	},
	async clearDraft(id) {
		await client.request("review.clearDraft", { worktree, id });
	},
	async secondOpinion({ provider, skill, config }) {
		await client.request("review.secondOpinion", {
			worktree,
			provider,
			skill,
			...(config === undefined ? {} : { config }),
		});
	},
	async syncComments() {
		await client.request("review.syncComments", { worktree });
	},
});
