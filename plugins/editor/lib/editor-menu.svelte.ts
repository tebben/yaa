import type { PanelContext } from "@yaa/plugin-api/ui";
import { editor } from "monaco-editor/editor";
import type { Attachment } from "svelte/attachments";
import { codeFence } from "./code-fence.ts";

type EditorMenuOptions = {
	panel: PanelContext;
	// The markdown of the read view on screen.
	markdown(): string | undefined;
	fail(reason: unknown): void;
};

type Target =
	| { kind: "code"; on: editor.ICodeEditor }
	| { kind: "markdown"; element: HTMLElement };

// The editor's context menus: on a code editor, `editor.code`; on the
// markdown read view, `editor.markdown`. Their copy commands act on what the
// menu opened on.
export const createEditorMenu = ({
	panel,
	markdown,
	fail,
}: EditorMenuOptions) => {
	let target: Target | undefined;
	const copy = (text: string) => {
		panel.copy(text).catch(fail);
	};
	// The code selected in the editor, empty when nothing is.
	const selectedCode = (on: editor.ICodeEditor) => {
		const selection = on.getSelection();
		const model = on.getModel();
		return selection === null || model === null || selection.isEmpty()
			? ""
			: model.getValueInRange(selection);
	};
	// The text selected in the read view.
	const selectedText = (element: HTMLElement) => {
		const selection = getSelection();
		return selection !== null &&
			!selection.isCollapsed &&
			element.contains(selection.anchorNode)
			? selection.toString()
			: "";
	};

	const keys = () => ({
		"editor.selection":
			target?.kind === "code"
				? selectedCode(target.on) !== ""
				: target?.kind === "markdown" && selectedText(target.element) !== "",
	});

	return {
		// The menu of a code editor, or of either side of a diff, in the element
		// that holds it.
		code: panel.contextMenu("editor.code", {
			open: (event) => {
				const on = event.target instanceof Node ? event.target : null;
				const code = editor
					.getEditors()
					.find((one) => one.getContainerDomNode().contains(on));
				target = code === undefined ? undefined : { kind: "code", on: code };
			},
			close: () => {
				target = undefined;
			},
			keys,
			mark: false,
		}),
		// The menu of the markdown read view.
		markdown: ((element) =>
			panel.contextMenu("editor.markdown", {
				open: () => {
					target = { kind: "markdown", element };
				},
				close: () => {
					target = undefined;
				},
				keys,
				mark: false,
			})(element)) satisfies Attachment<HTMLElement>,
		commands: {
			// The selected code or text.
			"editor.copy": () => {
				if (target === undefined) return;
				const text =
					target.kind === "code"
						? selectedCode(target.on)
						: selectedText(target.element);
				if (text !== "") copy(text);
			},
			// The selected code in a fenced block, or the read view's markdown.
			"editor.copyMarkdown": () => {
				if (target?.kind === "code") {
					const code = selectedCode(target.on);
					const language = target.on.getModel()?.getLanguageId();
					if (code !== "") copy(codeFence(code, language ?? "plaintext"));
				} else if (target?.kind === "markdown") {
					const text = markdown();
					if (text !== undefined) copy(text);
				}
			},
		},
	};
};
