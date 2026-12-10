// The editor panel's annotations: drawn in its editors, and the one being
// written. New issue from selection quotes the same selected lines.
import { snippetAt } from "@yaa/contracts/annotation-anchor";
import type { Annotation, LinesAnchor } from "@yaa/contracts/annotations";
import type { ReviewView } from "@yaa/contracts/review";
import type { PanelContext } from "@yaa/plugin-api/ui";
import { focusStayed } from "@yaa/ui/focus";
import type { editor } from "monaco-editor/editor";
import { tick } from "svelte";
import {
	type AnnotatedModel,
	type CardActions,
	createAnnotationLayer,
} from "./annotation-layer.svelte.ts";
import { selectedLines } from "./annotation-places.ts";

// One of the panel's editors, and the text it shows that can be annotated.
export type AnnotationTarget = {
	editor(): editor.ICodeEditor | undefined;
	text(): AnnotatedModel | undefined;
};

type AnnotationsOptions = {
	panel: PanelContext;
	// The targets in the order the annotate command tries them: it takes the
	// one with focus, else the first with a text.
	targets: readonly AnnotationTarget[];
	fail(reason: unknown): void;
};

type Writing = {
	anchor: LinesAnchor;
	// A question goes to the review's agent at once.
	ask: boolean;
	// Takes focus back once the annotation is written.
	editor: editor.ICodeEditor;
};

// Call while the component sets up.
export const createAnnotations = ({
	panel,
	targets,
	fail,
}: AnnotationsOptions) => {
	let annotations = $state.raw<readonly Annotation[]>([]);
	let review = $state.raw<ReviewView | null>(null);
	panel.review.watch((next) => {
		review = next;
	}, fail);
	let writing = $state.raw<Writing>();
	let text = $state("");
	let saving = $state(false);
	let field: HTMLElement | undefined;
	panel.annotations.watch((next) => {
		annotations = next;
	}, fail);

	const write = (
		on: editor.ICodeEditor,
		{ model, path, source }: AnnotatedModel,
		{ startLine, endLine }: { startLine: number; endLine: number },
		ask = false,
	) => {
		writing = {
			editor: on,
			ask,
			anchor: {
				scope: "lines",
				path,
				source,
				startLine,
				endLine,
				snippet: snippetAt(model.getLinesContent(), startLine, endLine),
			},
		};
		void tick().then(() => field?.focus());
	};

	const run = (task: Promise<unknown>) => {
		task.catch(fail);
	};
	// The card's buttons; a question's thread is the review panel's.
	const actions: CardActions = {
		fix: (one) =>
			run(
				review === null ? panel.annotations.send() : panel.review.fix([one.id]),
			),
		ask: (one) => {
			panel.annotations.select({ id: one.id, ask: true, reveal: false });
			panel.showPanel("review");
		},
		dismiss: (one) =>
			run(panel.annotations.update(one.id, { state: "dismissed" })),
		open: (one) => {
			panel.annotations.select({ id: one.id, ask: false, reveal: false });
			panel.showPanel("review");
		},
	};
	const layers: (ReturnType<typeof createAnnotationLayer> | undefined)[] = [];

	for (const [index, target] of targets.entries()) {
		let layer = $state.raw<ReturnType<typeof createAnnotationLayer>>();
		$effect(() => {
			const on = target.editor();
			if (on === undefined) return;
			const made = createAnnotationLayer(
				on,
				(lines) => {
					const shown = target.text();
					if (shown !== undefined) write(on, shown, lines);
				},
				actions,
			);
			layer = made;
			layers[index] = made;
			return () => {
				layer = undefined;
				layers[index] = undefined;
				made.dispose();
			};
		});
		$effect(() => layer?.show(target.text(), annotations));
	}

	const annotatable = () =>
		targets.flatMap((target) => {
			const on = target.editor();
			const shown = target.text();
			return on && shown ? [{ on, shown }] : [];
		});
	// The editor with focus, else the first with a text, and its selection.
	const selected = () => {
		const found = annotatable();
		const target = found.find(({ on }) => on.hasTextFocus()) ?? found[0];
		const selection = target?.on.getSelection();
		return target && selection ? { ...target, selection } : undefined;
	};
	const annotate = (ask: boolean) => {
		const at = selected();
		if (at) write(at.on, at.shown, selectedLines(at.selection), ask);
	};
	// New issue from selection: the selected lines, whole, quoted with where
	// they are (docs/spec/04-connectors.md, Entry points).
	const newIssue = () => {
		const at = selected();
		if (at === undefined || at.selection.isEmpty()) return;
		const { model, path, source } = at.shown;
		const { startLine, endLine } = selectedLines(at.selection);
		panel.newIssue.open({
			kind: "code",
			path,
			source,
			startLine,
			endLine,
			language: model.getLanguageId(),
			text: model
				.getLinesContent()
				.slice(startLine - 1, endLine)
				.join("\n"),
		});
	};
	// Registered only while there is a text to annotate.
	const can = $derived(targets.some((target) => target.text() !== undefined));
	$effect(() => {
		if (!can) return;
		const commands = [
			panel.commands.register("editor.annotate", () => annotate(false)),
			panel.commands.register("editor.ask", () => annotate(true)),
			panel.commands.register("editor.newIssue", newIssue),
		];
		return () => {
			for (const command of commands) command.dispose();
		};
	});
	// Moving through annotations in the review panel shows them here, once
	// the diff that has them is drawn.
	panel.annotations.watchSelected((selection) => {
		if (selection === undefined || !selection.reveal) return;
		let tries = 0;
		const reveal = () => {
			if (layers.some((layer) => layer?.reveal(selection.id))) return;
			tries += 1;
			if (tries < 20) setTimeout(reveal, 50);
		};
		reveal();
	});

	// Ends the writing; the editor it was for, to take focus back.
	const finish = () => {
		const back = writing?.editor;
		writing = undefined;
		text = "";
		return back;
	};
	const close = () => finish()?.focus();
	const save = async () => {
		if (writing === undefined || saving || text.trim() === "") return;
		const { anchor, ask } = writing;
		const before = document.activeElement;
		saving = true;
		try {
			await (ask
				? panel.annotations.ask({ anchor, text })
				: panel.annotations.add({ anchor, text }));
			const back = finish();
			if (focusStayed(before)) back?.focus();
		} catch (error) {
			fail(error);
		} finally {
			saving = false;
		}
	};
	// Registered only while one is written, so their keys are free otherwise.
	$effect(() => {
		if (writing === undefined) return;
		const registered = [
			panel.commands.register("editor.annotation.save", () => void save()),
			panel.commands.register("editor.annotation.cancel", close),
		];
		return () => {
			for (const command of registered) command.dispose();
		};
	});

	return {
		// What is being annotated, if something is.
		get writing() {
			return writing;
		},
		get text() {
			return text;
		},
		set text(next: string) {
			text = next;
		},
		get saving() {
			return saving;
		},
		field(element: HTMLElement) {
			field = element;
			return () => {
				field = undefined;
			};
		},
		save: () => void save(),
		cancel: close,
	};
};

export type EditorAnnotations = ReturnType<typeof createAnnotations>;
