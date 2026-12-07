import type { QuestionAnswer } from "@yaa/contracts/agent-events";
import type { Artifact } from "@yaa/contracts/artifacts";
import type { PanelContext } from "@yaa/plugin-api/ui";
import { createWorktreeImages } from "@yaa/ui/images";
import { SvelteMap } from "svelte/reactivity";
import { worktreeFile } from "./file-reference.ts";
import type { FieldValues } from "./question.ts";
import { committedTarget, uncommittedTarget } from "./review-target.ts";
import type { Session } from "./sessions.svelte.ts";

type TranscriptViewOptions = {
	panel: PanelContext;
	session(): Session | undefined;
	// Whether thinking shows unfolded unless folded by hand.
	expandThinking(): boolean;
	failed(reason: unknown): void;
};

// What a transcript's entries do and remember. It is kept here, not in the
// entries, which the virtual list unmounts as they scroll away.
export const createTranscriptView = ({
	panel,
	session,
	expandThinking,
	failed,
}: TranscriptViewOptions) => {
	// The entries opened or closed by hand.
	const toggled = new SvelteMap<string, boolean>();
	const answers = new SvelteMap<string, FieldValues>();
	// The step each question is at.
	const steps = new SvelteMap<string, number>();
	type TranscriptScroller = {
		readonly atStart: boolean;
		readonly atEnd: boolean;
		page(pages: number): void;
		halfPage(direction: 1 | -1): void;
		scrollToStart(): void;
		scrollToEnd(): void;
	};
	let scroller: TranscriptScroller | undefined;
	let transcript: HTMLElement | undefined;

	const entry = (key: number) => `${session()?.id} ${key}`;
	const send = (action: (sessionId: string) => Promise<void>) => {
		const id = session()?.id;
		if (id !== undefined) action(id).catch(failed);
	};
	const root = panel.worktree.path;

	const review = async (path: string) => {
		const changes = await panel.git.changes();
		const target =
			uncommittedTarget(path, changes) ??
			committedTarget(path, await panel.git.lastChange(path));
		panel.openDocument({ target });
	};

	return {
		root,
		// The worktree's images the transcript shows.
		images: createWorktreeImages(panel.files, failed),
		// Opens a file of the worktree in the editor; a relative path or one
		// under its folder.
		openFile(path: string, line?: number) {
			const found = worktreeFile(path, root);
			if (found !== undefined)
				panel.openDocument({
					target: { kind: "file", path: found },
					at: line === undefined ? undefined : { line },
				});
		},
		// Opens a version of one of the chat's artifacts in the editor, where
		// its tab shows the version opened last. `focus` false leaves focus in
		// the chat, in a preview tab.
		openArtifact(artifact: Artifact, focus = true) {
			const chat = session()?.id;
			if (chat === undefined) return;
			panel.openDocument({
				target: {
					kind: "artifact",
					chat,
					id: artifact.id,
					version: artifact.version,
					title: artifact.title,
					folder: artifact.folder,
					file: artifact.file,
				},
				focus,
			});
		},
		// Publishes a file the agent wrote outside the worktree.
		keepArtifact(path: string) {
			send((id) => panel.agents.keepArtifact(id, path));
		},
		// Opens a changed file's diff in the editor.
		review(path: string) {
			const found = worktreeFile(path, root);
			if (found !== undefined) review(found).catch(failed);
		},
		get expandThinking() {
			return expandThinking();
		},
		isOpen: (key: number, otherwise: boolean) =>
			toggled.get(entry(key)) ?? otherwise,
		toggle(key: number, otherwise: boolean) {
			const id = entry(key);
			toggled.set(id, !(toggled.get(id) ?? otherwise));
		},
		values: (key: number): FieldValues => answers.get(entry(key)) ?? {},
		setValue(key: number, name: string, value: FieldValues[string]) {
			const id = entry(key);
			answers.set(id, { ...answers.get(id), [name]: value });
		},
		stepOf: (key: number) => steps.get(entry(key)) ?? 0,
		setStep(key: number, step: number) {
			steps.set(entry(key), step);
		},
		answerPermission(requestId: string, optionId: string) {
			send((id) => panel.agents.answerPermission(id, requestId, optionId));
		},
		answerQuestion(requestId: string, answer: QuestionAnswer) {
			send((id) => panel.agents.answerQuestion(id, requestId, answer));
		},
		// The list on screen says how it scrolls.
		scrolls(scroll: TranscriptScroller) {
			scroller = scroll;
			return () => {
				if (scroller === scroll) scroller = undefined;
			};
		},
		scroll: (pages: number) => scroller?.page(pages),
		halfPage(direction: 1 | -1): boolean {
			if (scroller === undefined) return false;
			if (direction < 0 ? scroller.atStart : scroller.atEnd) return false;
			scroller.halfPage(direction);
			return true;
		},
		scrollToStart(): boolean {
			if (scroller === undefined || scroller.atStart) return false;
			scroller.scrollToStart();
			return true;
		},
		scrollToEnd(): boolean {
			if (scroller === undefined || scroller.atEnd) return false;
			scroller.scrollToEnd();
			return true;
		},
		// The element around the transcript, which the keys move through.
		holds(element: HTMLElement) {
			transcript = element;
			return () => {
				if (transcript === element) transcript = undefined;
			};
		},
		// Moves focus to the next or previous thing in the transcript that opens
		// or closes, while focus is already on one. At either end, scrolls a page
		// while more transcript lies ahead, then returns false so container
		// navigation reaches controls above or below (such as Plan, ChatShelf,
		// and Composer).
		step(direction: 1 | -1): boolean {
			const active = document.activeElement;
			if (transcript === undefined || !(active instanceof HTMLElement)) {
				return false;
			}
			if (!transcript.contains(active)) return false;
			const rows = [...transcript.querySelectorAll<HTMLElement>("[data-nav]")];
			const at = rows.indexOf(active);
			if (at < 0) return false;
			const row = rows[at + direction];
			if (row !== undefined) {
				row.focus({ preventScroll: false });
				return true;
			}
			if (scroller === undefined) return false;
			if (direction > 0 ? scroller.atEnd : scroller.atStart) return false;
			scroller.page(direction);
			return true;
		},
	};
};

export type TranscriptView = ReturnType<typeof createTranscriptView>;
