import type { IssueDraft, QuestionAnswer } from "@yaa/contracts/agent-events";
import {
	type Annotation,
	matchesAnnotationId,
} from "@yaa/contracts/annotations";
import type { Artifact } from "@yaa/contracts/artifacts";
import { errorMessage } from "@yaa/contracts/errors";
import type { PanelContext } from "@yaa/plugin-api/ui";
import { createWorktreeImages } from "@yaa/ui/images";
import type { Attachment } from "svelte/attachments";
import { SvelteMap, SvelteSet } from "svelte/reactivity";
import type { Block } from "./activity.ts";
import { type RecallItem, recallLink, recallSearchLink } from "./citations.ts";
import { worktreeFile } from "./file-reference.ts";
import type { FieldValues } from "./question.ts";
import { committedTarget, uncommittedTarget } from "./review-target.ts";
import type { Session } from "./sessions.svelte.ts";

type TranscriptViewOptions = {
	panel: PanelContext;
	session(): Session | undefined;
	// Whether thinking shows unfolded unless folded by hand.
	expandThinking(): boolean;
	codeLineNumbers(): boolean;
	failed(reason: unknown): void;
};

// What a transcript's entries do and remember. It is kept here, not in the
// entries, which the virtual list unmounts as they scroll away.
export const createTranscriptView = ({
	panel,
	session,
	expandThinking,
	codeLineNumbers,
	failed,
}: TranscriptViewOptions) => {
	// The entries opened or closed by hand.
	const toggled = new SvelteMap<string, boolean>();
	const answers = new SvelteMap<string, FieldValues>();
	// The step each question is at.
	const steps = new SvelteMap<string, number>();
	// The issue drafts being created, and why the last create of each failed.
	const creating = new SvelteSet<string>();
	const draftFailures = new SvelteMap<string, string>();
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

	// The message a context menu opened on: its text as written, and the
	// element that shows it.
	let target: { text: string; element: HTMLElement } | undefined;
	// The text selected in the target, if any is.
	const selected = () => {
		const selection = getSelection();
		return target !== undefined &&
			selection !== null &&
			!selection.isCollapsed &&
			target.element.contains(selection.anchorNode)
			? selection.toString()
			: "";
	};
	const entryOf = (node: Node | null | undefined) =>
		(node instanceof Element
			? node
			: node?.parentElement
		)?.closest<HTMLElement>("[data-entry]") ?? undefined;
	const menuKeys = () => ({
		"chat.message": target !== undefined,
		"chat.selection": selected() !== "",
	});
	// The text of each prompt and message on screen, as written.
	const written = new WeakMap<HTMLElement, string>();
	const aimAt = (element: HTMLElement | undefined) => {
		const text = element === undefined ? undefined : written.get(element);
		target =
			element === undefined || text === undefined
				? undefined
				: { text, element };
	};

	const entry = (key: number) => `${session()?.id} ${key}`;
	const send = (action: (sessionId: string) => Promise<void>) => {
		const id = session()?.id;
		if (id !== undefined) action(id).catch(failed);
	};
	const root = panel.worktree.path;
	// The worktree's findings, which a review's turns name.
	let annotations = $state.raw<readonly Annotation[]>([]);
	panel.annotations.watch((next) => {
		annotations = next;
	}, failed);
	const finding = (id: string) =>
		annotations.find((one) => matchesAnnotationId(one, id));

	const review = async (path: string) => {
		const changes = await panel.git.changes();
		const target =
			uncommittedTarget(path, changes) ??
			committedTarget(path, await panel.git.lastChange(path));
		panel.openDocument({ target });
	};

	return {
		root,
		// A finding as a review's turn names it: `#3` and its title.
		findingTitle(id: string) {
			const one = finding(id);
			if (one === undefined) return undefined;
			const title = one.title ?? one.text.split("\n")[0];
			return one.number === undefined ? title : `#${one.number} ${title}`;
		},
		// Shows a finding in the review panel, and its lines in the editor.
		openFinding(id: string) {
			const one = finding(id);
			if (one === undefined) return;
			panel.annotations.select({ id: one.id, reveal: true });
			panel.showPanel("review");
		},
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
		get codeLineNumbers() {
			return codeLineNumbers();
		},
		copyCode(code: string, copied: () => void) {
			panel.copy(code).then(copied, failed);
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
		// Whether the draft is being created, and why its last create failed.
		creatingDraft: (key: number) => creating.has(entry(key)),
		draftFailure: (key: number) => draftFailures.get(entry(key)),
		// Creates the draft as it is; a failure stays on its card.
		createDraft(key: number, draft: IssueDraft, start: boolean) {
			const sessionId = session()?.id;
			const id = entry(key);
			if (sessionId === undefined || creating.has(id)) return;
			creating.add(id);
			draftFailures.delete(id);
			panel.newIssue
				.create({ ...draft, sessionId }, start)
				.catch((reason: unknown) => draftFailures.set(id, errorMessage(reason)))
				.finally(() => creating.delete(id));
		},
		editDraft(draft: IssueDraft) {
			const sessionId = session()?.id;
			if (sessionId !== undefined) panel.newIssue.edit({ ...draft, sessionId });
		},
		discardDraft(draft: IssueDraft) {
			send((sessionId) => panel.newIssue.discard({ ...draft, sessionId }));
		},
		copyText(text: string) {
			panel.copy(text).catch(failed);
		},
		// Each knowledge base item the chat recalled, by the token agents cite.
		get citations() {
			return session()?.transcript.citations ?? {};
		},
		// Shows a recalled item in the Knowledge section, or a passage's
		// original in the system's app for it.
		openRecall(item: RecallItem, original = false) {
			panel.openLink(recallLink(item, original));
		},
		// Searches every space in the Knowledge section for what the agent
		// searched.
		openSearch(query: string) {
			panel.openLink(recallSearchLink(query));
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
		// A prompt's or a message's context menu, on the element that shows it,
		// which is what the menu acts on.
		entryMenu(block: Block): Attachment<HTMLElement> | undefined {
			const item = block.kind === "item" ? block.item : undefined;
			if (item?.kind !== "prompt" && item?.kind !== "message") return;
			const { text } = item;
			return (element) => {
				written.set(element, text);
				return panel.contextMenu("chat.message", {
					open: () => aimAt(element),
					keys: menuKeys,
				})(element);
			};
		},
		// Elsewhere in the transcript, by key, the menu of the message with the
		// selection in it, or else of the last one on screen; none on an entry
		// that is not a message.
		menu: panel.contextMenu("chat.message", {
			mark: false,
			open: (event) =>
				aimAt(
					entryOf(event.target instanceof Node ? event.target : undefined) ??
						entryOf(getSelection()?.anchorNode) ??
						[
							...(transcript?.querySelectorAll<HTMLElement>("[data-entry]") ??
								[]),
						].findLast((entry) => written.has(entry)),
				),
			keys: menuKeys,
		}),
		// The selected text of the target, or all of it as shown.
		copy() {
			if (target === undefined) return;
			const text = selected() || target.element.innerText;
			panel.copy(text).catch(failed);
		},
		// The target as the agent or the user wrote it.
		copyMarkdown() {
			if (target !== undefined) panel.copy(target.text).catch(failed);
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
