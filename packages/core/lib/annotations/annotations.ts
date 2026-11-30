import { randomUUID } from "node:crypto";
import { locate, textLines } from "@yaa/contracts/annotation-anchor";
import type {
	Annotation,
	AnnotationChange,
	AnnotationDraft,
	AnnotationSource,
} from "@yaa/contracts/annotations";
import { createKeyedQueue } from "../git/keyed-queue.ts";
import type { AnnotationStore } from "../storage/annotation-store.ts";
import { reviewMessage } from "./review-message.ts";

export type AnnotationsOptions = {
	store: AnnotationStore;
	// The text of a worktree's file in the source; undefined when it has none
	// there that can be read.
	read(
		worktree: string,
		source: AnnotationSource,
		path: string,
	): Promise<string | undefined>;
	// Sends the text to the worktree's active chat; rejects with why it could
	// not.
	send(worktree: string, text: string): Promise<void>;
	changed(worktree: string, annotations: readonly Annotation[]): void;
};

// The annotation where its lines are now, or marked stale where it was
// (docs/spec/06-git-review-pr.md).
const anchor = (
	annotation: Annotation,
	text: readonly string[] | undefined,
): Annotation => {
	const { snippet, startLine, endLine, stale } = annotation;
	const at = text && locate(snippet, text, startLine);
	if (at === undefined) {
		return stale ? annotation : { ...annotation, stale: true };
	}
	const end = at + snippet.lines.length - 1;
	return !stale && at === startLine && end === endLine
		? annotation
		: { ...annotation, startLine: at, endLine: end, stale: false };
};

// The worktrees' annotations, which core holds
// (docs/decisions/0050-core-owns-annotations.md).
export const createAnnotations = ({
	store,
	read,
	send,
	changed,
}: AnnotationsOptions) => {
	// One thing at a time per worktree, so nothing writes over a change made
	// while it was reading.
	const queue = createKeyedQueue();

	const publish = (worktree: string) => changed(worktree, store.list(worktree));

	// Anchors the annotations to their texts as they are now.
	const reanchor = async (worktree: string, annotations: Annotation[]) => {
		const texts = new Map<string, Promise<string[] | undefined>>();
		const textOf = ({ source, path }: Annotation) => {
			const key = `${source} ${path}`;
			let text = texts.get(key);
			if (text === undefined) {
				text = read(worktree, source, path).then((found) =>
					found === undefined ? undefined : textLines(found),
				);
				texts.set(key, text);
			}
			return text;
		};
		return Promise.all(
			annotations.map(async (one) => anchor(one, await textOf(one))),
		);
	};

	// The worktree's annotations, anchored, stored and published if any moved.
	const refreshed = async (worktree: string) => {
		const stored = store.list(worktree);
		const anchored = await reanchor(worktree, stored);
		const moved = anchored.filter((one, index) => one !== stored[index]);
		for (const one of moved) store.save(worktree, one);
		if (moved.length > 0) publish(worktree);
		return anchored;
	};

	const found = (worktree: string, id: string) => {
		const one = store.list(worktree).find((other) => other.id === id);
		if (one === undefined) throw new Error("The annotation is gone");
		return one;
	};

	return {
		list: (worktree: string) => queue.run(worktree, () => refreshed(worktree)),
		// After the worktree's files, or git's view of them, may have changed.
		refresh: (worktree: string) =>
			queue.run(worktree, async () => {
				await refreshed(worktree);
			}),
		add: (worktree: string, draft: AnnotationDraft) =>
			queue.run(worktree, async () => {
				const made: Annotation = {
					...draft,
					id: randomUUID(),
					state: "open",
					stale: false,
				};
				// The view's text may differ from the source's, as unsaved text
				// does.
				for (const one of await reanchor(worktree, [made])) {
					store.save(worktree, one);
				}
				publish(worktree);
			}),
		update: (worktree: string, id: string, change: AnnotationChange) =>
			queue.run(worktree, async () => {
				const one = found(worktree, id);
				store.save(worktree, {
					...one,
					text: change.text ?? one.text,
					state: change.state ?? one.state,
				});
				publish(worktree);
			}),
		remove: (worktree: string, id: string) =>
			queue.run(worktree, async () => {
				store.remove(worktree, id);
				publish(worktree);
			}),
		send: (worktree: string) =>
			queue.run(worktree, async () => {
				const open = (await refreshed(worktree)).filter(
					({ state }) => state === "open",
				);
				if (open.length === 0) throw new Error("No open annotations to send");
				await send(worktree, reviewMessage(open));
				for (const one of open) {
					store.save(worktree, { ...one, state: "sent" });
				}
				publish(worktree);
			}),
	};
};

export type Annotations = ReturnType<typeof createAnnotations>;
