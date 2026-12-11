// The editor panel's annotations: drawn in its editors, and the one being
// written. New issue from selection quotes the same selected lines.

import type { Extension } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { snippetAt } from "@yaa/contracts/annotation-anchor";
import type { Annotation, LinesAnchor } from "@yaa/contracts/annotations";
import type { ReviewView } from "@yaa/contracts/review";
import type { PanelContext } from "@yaa/plugin-api/ui";
import { registerCommands } from "@yaa/ui";
import { focusStayed } from "@yaa/ui/focus";
import { tick } from "svelte";
import {
	type AnnotatedDoc,
	type CardActions,
	createAnnotationLayer,
} from "./annotation-layer.svelte.ts";
import { selectionLines } from "./code-editor.svelte.ts";

// One of the panel's editors, and the text it shows that can be annotated.
export type AnnotationTarget = {
	view(): EditorView | undefined;
	text(): AnnotatedDoc | undefined;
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
	view: EditorView;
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
		on: EditorView,
		{ doc, path, source }: AnnotatedDoc,
		{ startLine, endLine }: { startLine: number; endLine: number },
		ask = false,
	) => {
		writing = {
			view: on,
			ask,
			anchor: {
				scope: "lines",
				path,
				source,
				startLine,
				endLine,
				snippet: snippetAt(doc.lines(), startLine, endLine),
			},
		};
		void tick().then(() => field?.focus());
	};

	const run = (task: Promise<unknown>) => {
		task.catch(fail);
	};
	const compose = (one: Annotation, to: "ask" | "fix") => {
		panel.annotations.select({ id: one.id, compose: to, reveal: false });
		panel.showPanel("review");
	};
	// The card's buttons. A question's thread is the review panel's, and so
	// is the note that says how a review's finding is to be fixed.
	const actions: CardActions = {
		fix: (one) => {
			if (review === null) run(panel.annotations.send());
			else compose(one, "fix");
		},
		ask: (one) => compose(one, "ask"),
		dismiss: (one) =>
			run(panel.annotations.update(one.id, { state: "dismissed" })),
		open: (one) => {
			panel.annotations.select({ id: one.id, reveal: false });
			panel.showPanel("review");
		},
	};
	// One for each target, whose editors have its extension.
	const layers = targets.map((target) => {
		const layer = createAnnotationLayer((on, lines) => {
			const shown = target.text();
			if (shown !== undefined) write(on, shown, lines);
		}, actions);
		$effect(() => layer.show(target.view(), target.text(), annotations));
		return layer;
	});

	const annotatable = () =>
		targets.flatMap((target) => {
			const on = target.view();
			const shown = target.text();
			return on && shown ? [{ on, shown }] : [];
		});
	// The editor with focus, else the first with a text, and its selection.
	const selected = () => {
		const found = annotatable();
		const target = found.find(({ on }) => on.hasFocus) ?? found[0];
		return target && { ...target, lines: selectionLines(target.on.state) };
	};
	const annotate = (ask: boolean) => {
		const at = selected();
		if (at) write(at.on, at.shown, at.lines, ask);
	};
	// New issue from selection: the selected lines, whole, quoted with where
	// they are (docs/spec/04-connectors.md, Entry points).
	const newIssue = () => {
		const at = selected();
		if (at === undefined || at.lines.empty) return;
		const { doc, path, source } = at.shown;
		const { startLine, endLine } = at.lines;
		panel.newIssue.open({
			kind: "code",
			path,
			source,
			startLine,
			endLine,
			language: doc.language?.id ?? "plaintext",
			text: doc
				.lines()
				.slice(startLine - 1, endLine)
				.join("\n"),
		});
	};
	// Registered only while there is a text to annotate.
	registerCommands(
		panel.commands,
		{
			"editor.annotate": () => annotate(false),
			"editor.ask": () => annotate(true),
			"editor.newIssue": newIssue,
		},
		() => targets.some((target) => target.text() !== undefined),
	);
	// Moving through annotations in the review panel shows them here, once
	// the diff that has them is drawn.
	panel.annotations.watchSelected((selection) => {
		if (selection === undefined || !selection.reveal) return;
		let tries = 0;
		const reveal = () => {
			if (layers.some((layer) => layer.reveal(selection.id))) return;
			tries += 1;
			if (tries < 20) setTimeout(reveal, 50);
		};
		reveal();
	});

	// Ends the writing; the editor it was for, to take focus back.
	const finish = () => {
		const back = writing?.view;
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
	registerCommands(
		panel.commands,
		{
			"editor.annotation.save": () => void save(),
			"editor.annotation.cancel": close,
		},
		() => writing !== undefined,
	);

	return {
		// What the editor of one of the targets has.
		extensionOf(target: AnnotationTarget): Extension {
			const layer = layers[targets.indexOf(target)];
			if (layer === undefined) throw new Error("Not an annotation target");
			return layer.extension;
		},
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
