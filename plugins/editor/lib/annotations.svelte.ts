// The editor panel's annotations: drawn in its editors, and the one being
// written.
import { snippetAt } from "@yaa/contracts/annotation-anchor";
import type { Annotation, AnnotationDraft } from "@yaa/contracts/annotations";
import type { PanelContext } from "@yaa/plugin-api/ui";
import type { editor } from "monaco-editor/editor";
import { tick } from "svelte";
import {
	type AnnotatedModel,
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

type Writing = Omit<AnnotationDraft, "text"> & {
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
	) => {
		writing = {
			editor: on,
			path,
			source,
			startLine,
			endLine,
			snippet: snippetAt(model.getLinesContent(), startLine, endLine),
		};
		void tick().then(() => field?.focus());
	};

	for (const target of targets) {
		let layer = $state.raw<ReturnType<typeof createAnnotationLayer>>();
		$effect(() => {
			const on = target.editor();
			if (on === undefined) return;
			const made = createAnnotationLayer(on, (lines) => {
				const shown = target.text();
				if (shown !== undefined) write(on, shown, lines);
			});
			layer = made;
			return () => {
				layer = undefined;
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
	const annotate = () => {
		const found = annotatable();
		const target = found.find(({ on }) => on.hasTextFocus()) ?? found[0];
		const selection = target?.on.getSelection();
		if (target && selection) {
			write(target.on, target.shown, selectedLines(selection));
		}
	};
	// Registered only while there is a text to annotate.
	const can = $derived(targets.some((target) => target.text() !== undefined));
	$effect(() => {
		if (!can) return;
		const command = panel.commands.register("editor.annotate", annotate);
		return () => command.dispose();
	});

	const close = () => {
		const back = writing?.editor;
		writing = undefined;
		text = "";
		back?.focus();
	};
	const save = async () => {
		if (writing === undefined || saving || text.trim() === "") return;
		const { editor: _, ...place } = writing;
		saving = true;
		try {
			await panel.annotations.add({ ...place, text });
			close();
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
