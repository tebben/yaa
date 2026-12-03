import { randomUUID } from "node:crypto";
import { locate, textLines } from "@yaa/contracts/annotation-anchor";
import {
	type Annotation,
	type AnnotationAuthor,
	type AnnotationChange,
	type AnnotationDraft,
	type AnnotationSource,
	matchesAnnotationId,
	sourceKey,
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
	// Sends the text to the worktree's chat; rejects with why it could not.
	send(worktree: string, text: string): Promise<void>;
	changed(worktree: string, annotations: readonly Annotation[]): void;
	now?: () => number;
};

// What an annotation made other than by a view's draft starts with.
export type AnnotationExtra = Partial<
	Pick<
		Annotation,
		| "author"
		| "title"
		| "finding"
		| "pick"
		| "unread"
		| "thread"
		| "published"
		| "state"
		| "replies"
		| "at"
	>
>;

// The annotation where its lines are now, or marked stale where it was
// (docs/spec/06-git-review-pr.md). Only lines move.
const anchored = (
	annotation: Annotation,
	text: readonly string[] | undefined,
): Annotation => {
	const { anchor, stale } = annotation;
	if (anchor.scope !== "lines") return annotation;
	const { snippet, startLine, endLine } = anchor;
	const at = text && locate(snippet, text, startLine);
	if (at === undefined) {
		return stale ? annotation : { ...annotation, stale: true };
	}
	const end = at + snippet.lines.length - 1;
	return !stale && at === startLine && end === endLine
		? annotation
		: {
				...annotation,
				anchor: { ...anchor, startLine: at, endLine: end },
				stale: false,
			};
};

// The worktrees' annotations, which core holds
// (docs/decisions/0050-core-owns-annotations.md).
export const createAnnotations = ({
	store,
	read,
	send,
	changed,
	now = Date.now,
}: AnnotationsOptions) => {
	// One thing at a time per worktree, so nothing writes over a change made
	// while it was reading.
	const queue = createKeyedQueue();

	const publish = (worktree: string) => changed(worktree, store.list(worktree));

	// Anchors the annotations to their texts as they are now.
	const reanchor = async (worktree: string, annotations: Annotation[]) => {
		const texts = new Map<string, Promise<string[] | undefined>>();
		const textOf = ({ anchor }: Annotation) => {
			if (anchor.scope !== "lines") return Promise.resolve(undefined);
			const key = `${sourceKey(anchor.source)} ${anchor.path}`;
			let text = texts.get(key);
			if (text === undefined) {
				text = read(worktree, anchor.source, anchor.path).then((found) =>
					found === undefined ? undefined : textLines(found),
				);
				texts.set(key, text);
			}
			return text;
		};
		return Promise.all(
			annotations.map(async (one) => anchored(one, await textOf(one))),
		);
	};

	// The worktree's annotations, anchored, stored and published if any moved.
	const refreshed = async (worktree: string) => {
		const stored = store.list(worktree);
		const anchoredNow = await reanchor(worktree, stored);
		const moved = anchoredNow.filter((one, index) => one !== stored[index]);
		for (const one of moved) store.save(worktree, one);
		if (moved.length > 0) publish(worktree);
		return anchoredNow;
	};

	const found = (worktree: string, id: string) => {
		const one = store
			.list(worktree)
			.find((other) => matchesAnnotationId(other, id));
		if (one === undefined) throw new Error(`No annotation ${id}`);
		return one;
	};

	const add = (
		worktree: string,
		draft: AnnotationDraft,
		extra: AnnotationExtra = {},
	) =>
		queue.run(worktree, async () => {
			const existing = store.list(worktree);
			const nextNumber =
				existing.reduce((max, one) => Math.max(max, one.number ?? 0), 0) + 1;
			const made: Annotation = {
				...draft,
				id: randomUUID(),
				number: nextNumber,
				author: { kind: "you" },
				state: "open",
				stale: false,
				replies: [],
				pick: "no",
				unread: false,
				at: now(),
				...extra,
			};
			// The view's text may differ from the source's, as unsaved text
			// does.
			const [one = made] = await reanchor(worktree, [made]);
			store.save(worktree, one);
			publish(worktree);
			return one;
		});

	// Changes them in one go and publishes once; ids that are gone are
	// refused before anything changes.
	const edit = (
		worktree: string,
		ids: readonly string[],
		change: (annotation: Annotation) => Annotation,
	) =>
		queue.run(worktree, async () => {
			const changedOnes = ids.map((id) => change(found(worktree, id)));
			for (const one of changedOnes) store.save(worktree, one);
			publish(worktree);
			return changedOnes;
		});

	return {
		list: (worktree: string) => queue.run(worktree, () => refreshed(worktree)),
		// As stored, without reading the files.
		current: (worktree: string) => store.list(worktree),
		// After the worktree's files, or git's view of them, may have changed.
		refresh: (worktree: string) =>
			queue.run(worktree, async () => {
				await refreshed(worktree);
			}),
		add,
		edit,
		update: (worktree: string, id: string, change: AnnotationChange) =>
			edit(worktree, [id], (one) => ({
				...one,
				text: change.text ?? one.text,
				state: change.state ?? one.state,
				reason:
					change.state === "dismissed"
						? (change.reason ?? one.reason)
						: change.state === undefined
							? one.reason
							: undefined,
				pick: change.pick === undefined ? one.pick : change.pick ? "yes" : "no",
				unread: change.read ? false : one.unread,
			})),
		reply: (
			worktree: string,
			id: string,
			author: AnnotationAuthor,
			text: string,
		) =>
			edit(worktree, [id], (one) => ({
				...one,
				replies: [
					...one.replies,
					{ id: randomUUID(), author, text, at: now() },
				],
			})),
		remove: (worktree: string, id: string) =>
			queue.run(worktree, async () => {
				store.remove(worktree, id);
				publish(worktree);
			}),
		send: (worktree: string) =>
			queue.run(worktree, async () => {
				const open = (await refreshed(worktree)).filter(
					({ state, author }) => state === "open" && author.kind === "you",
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
