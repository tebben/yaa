import type { Disposable } from "@yaa/contracts/protocol";
import type { PanelAnnotations, ViewFiles } from "@yaa/plugin-api/ui";
import type { CoreConnection } from "../core-connection.ts";
import type { SelectedAnnotations } from "./selected-annotations.ts";

type PanelAnnotationsOptions = {
	core: CoreConnection;
	worktree: string;
	// The panel's access to the worktree's files, whose watch core needs to
	// keep the annotations anchored.
	files: Pick<ViewFiles, "watch">;
	// Disposes what the panel leaves registered when it closes.
	track(disposable: Disposable): Disposable;
	selected: SelectedAnnotations;
};

// One panel's access to its worktree's annotations.
export const createPanelAnnotations = ({
	core: { client, onRestart },
	worktree,
	files,
	track,
	selected,
}: PanelAnnotationsOptions): PanelAnnotations => ({
	watch(listener, failed) {
		// A change that arrives before the first answer is newer than it.
		let changed = false;
		let disposed = false;
		const live = client.subscribe("annotations.changed", (next) => {
			if (next.worktree !== worktree) return;
			changed = true;
			listener(next.annotations);
		});
		const read = () =>
			client.request("annotations.list", { worktree }).then(
				({ annotations }) => {
					if (!disposed && !changed) listener(annotations);
				},
				(reason: unknown) => {
					if (!disposed) failed(reason);
				},
			);
		// Core re-anchors them when it sees the files change.
		const watching = files.watch(() => {});
		watching.started().catch(failed);
		// A core that started again missed changes, which listing finds.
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
				watching.dispose();
			},
		});
	},
	async add(draft) {
		return (await client.request("annotations.add", { worktree, draft })).id;
	},
	async update(id, change) {
		await client.request("annotations.update", { worktree, id, change });
	},
	async remove(id) {
		await client.request("annotations.remove", { worktree, id });
	},
	async send() {
		await client.request("annotations.send", { worktree });
	},
	async ask(draft) {
		const { id } = await client.request("annotations.add", { worktree, draft });
		const { review } = await client.request("review.get", { worktree });
		if (review === null) {
			await client.request("annotations.send", { worktree });
		} else {
			await client.request("review.ask", { worktree, id });
		}
		return id;
	},
	select: (selection) => selected.select(worktree, selection),
	watchSelected: (listener) => track(selected.watch(worktree, listener)),
});
