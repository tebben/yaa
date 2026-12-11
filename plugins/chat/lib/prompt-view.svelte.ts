import {
	history,
	historyKeymap,
	insertNewline,
	standardKeymap,
} from "@codemirror/commands";
import { Compartment, EditorState, type Extension } from "@codemirror/state";
import {
	Decoration,
	drawSelection,
	EditorView,
	keymap,
	type ViewUpdate,
	WidgetType,
} from "@codemirror/view";
import type { PromptAttachment } from "@yaa/contracts/agent-events";
import { PARKABLE_CONTENT, watchParked } from "@yaa/ui/focus";
import { mount, unmount } from "svelte";
import AttachmentChip from "./AttachmentChip.svelte";
import { plainPrompt } from "./plain-prompt.ts";
import {
	chipField,
	type Draft,
	draftBetween,
	draftSchema,
	insertDraft,
	promptChips,
	promptState,
} from "./prompt-chips.ts";

// The clipboard type that carries a copied part of a prompt with its
// attachments, so pasting it into a prompt brings the chips back.
const CLIPBOARD_TYPE = "application/x-yaa-prompt";

const mounted = new WeakMap<HTMLElement, ReturnType<typeof mount>>();

// An attachment as its chip in the text. Its remove button deletes it as
// Backspace would, so undo brings it back.
class ChipWidget extends WidgetType {
	readonly attachment: PromptAttachment;
	constructor(attachment: PromptAttachment) {
		super();
		this.attachment = attachment;
	}
	override eq(other: ChipWidget) {
		return other.attachment === this.attachment;
	}
	toDOM(view: EditorView) {
		const dom = document.createElement("span");
		dom.className = "cm-chip";
		const onremove = () => {
			const at = view.posAtDOM(dom);
			view.dispatch({
				changes: { from: at, to: at + 1 },
				userEvent: "delete",
			});
			view.focus();
		};
		mounted.set(
			dom,
			mount(AttachmentChip, {
				target: dom,
				props: { attachment: this.attachment, onremove },
			}),
		);
		return dom;
	}
	override destroy(dom: HTMLElement) {
		const component = mounted.get(dom);
		if (component !== undefined) void unmount(component);
	}
}

const chips: Extension = [
	promptChips,
	EditorView.decorations.compute([chipField], (state) => {
		const ranges: ReturnType<Decoration["range"]>[] = [];
		state.field(chipField).between(0, state.doc.length, (from, to, chip) => {
			ranges.push(
				Decoration.replace({
					widget: new ChipWidget(chip.attachment),
				}).range(from, to),
			);
		});
		return Decoration.set(ranges);
	}),
	EditorView.atomicRanges.of((view) => view.state.field(chipField)),
];

// Copying a part with chips keeps them for a prompt, and their names for
// anywhere else.
const copy = (event: ClipboardEvent, view: EditorView, cut: boolean) => {
	const { from, to } = view.state.selection.main;
	const draft = draftBetween(view.state, from, to);
	if (event.clipboardData === null || draft.attachments.length === 0) {
		return false;
	}
	event.preventDefault();
	event.clipboardData.setData(
		"text/plain",
		plainPrompt(draft.text, draft.attachments),
	);
	event.clipboardData.setData(CLIPBOARD_TYPE, JSON.stringify(draft));
	if (cut && !view.state.readOnly) {
		view.dispatch({
			changes: { from, to },
			userEvent: "delete.cut",
			scrollIntoView: true,
		});
	}
	return true;
};

// A copied part of a prompt, from the clipboard; undefined for anything else.
const copiedDraft = (data: DataTransfer) => {
	const copied = data.getData(CLIPBOARD_TYPE);
	if (copied === "") return undefined;
	try {
		const parsed = draftSchema.safeParse(JSON.parse(copied));
		return parsed.success ? parsed.data : undefined;
	} catch {
		// Not ours after all: it pastes as text.
		return undefined;
	}
};

// The editor's class while the prompt is parked.
const PARKED_CLASS = "yaa-parked";

const theme = EditorView.theme({
	"&": {
		maxHeight: "calc(var(--spacing-row) * 8)",
		color: "var(--color-text)",
	},
	"&.cm-focused": { outline: "none" },
	".cm-scroller": {
		fontFamily: "inherit",
		lineHeight: "var(--leading-tight)",
	},
	".cm-content": {
		minHeight: "calc(var(--leading-tight) * 2)",
		padding: "0",
	},
	".cm-line": { padding: "0 var(--spacing-1_5)" },
	".cm-selectionBackground": { background: "var(--color-pressed)" },
	"&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground": {
		background: "var(--color-selection)",
	},
	// A thin caret while the prompt is typed in, and a block while it is
	// parked, as vim shows insert and normal mode.
	".cm-cursor": { borderLeft: "2px solid var(--color-text)" },
	[`&.${PARKED_CLASS} .cm-cursor`]: {
		width: "1ch",
		borderLeft: "none",
		background: "color-mix(in srgb, var(--color-accent) 55%, transparent)",
	},
	// A chip sits in the line like a word: with its border, as tall as the
	// line.
	".cm-chip .chip": {
		paddingBlock: "0",
		lineHeight: "calc(var(--leading-tight) - var(--spacing-0_5))",
		verticalAlign: "top",
	},
});

type PromptViewOptions = {
	label: string;
	// Takes the files of a paste, such as images; false when it took none,
	// so the paste goes on as text.
	pasteFiles(files: FileList): boolean;
	changed(update: ViewUpdate): void;
	parkedChange(parked: boolean): void;
};

// The prompt's editor in `parent`, a text field like a text area: Escape
// parks it, and while parked it takes no text. Each chat has a state of its
// own, with its own undo history, which `show` puts in the editor.
export const createPromptView = (
	parent: HTMLElement,
	{ label, pasteFiles, changed, parkedChange }: PromptViewOptions,
) => {
	const parking = new Compartment();
	// A parked prompt takes no text and shows its block cursor.
	const parkedAs = (now: boolean): Extension => [
		EditorState.readOnly.of(now),
		EditorView.editorAttributes.of(now ? { class: PARKED_CLASS } : {}),
	];
	let parked = false;
	const extensions: Extension = [
		chips,
		history(),
		theme,
		drawSelection(),
		EditorView.lineWrapping,
		EditorView.contentAttributes.of({
			"aria-label": label,
			tabindex: "0",
			[PARKABLE_CONTENT]: "",
		}),
		parking.of(parkedAs(false)),
		keymap.of([
			{ key: "Enter", run: insertNewline, shift: insertNewline },
			...standardKeymap,
			...historyKeymap,
		]),
		EditorView.domEventHandlers({
			copy: (event, view) => copy(event, view, false),
			cut: (event, view) => copy(event, view, true),
			paste(event, view) {
				const data = event.clipboardData;
				if (data === null || view.state.readOnly) return false;
				const copied = copiedDraft(data);
				if (copied === undefined && !pasteFiles(data.files)) return false;
				event.preventDefault();
				if (copied !== undefined) {
					const { from, to } = view.state.selection.main;
					view.dispatch({
						...insertDraft(copied, from, to),
						userEvent: "input.paste",
						scrollIntoView: true,
					});
				}
				return true;
			},
		}),
		EditorView.updateListener.of(changed),
	];
	const view = new EditorView({ parent });
	const applyParked = () =>
		view.dispatch({
			effects: parking.reconfigure(parkedAs(parked)),
		});
	const unwatch = watchParked(view.contentDOM, (now) => {
		parked = now;
		applyParked();
		parkedChange(now);
	});
	return {
		view,
		// A chat's prompt from its draft, with nothing to undo.
		stateFor: (draft: Draft) => promptState(draft, extensions),
		show(state: EditorState) {
			view.setState(state);
			if (parked) applyParked();
		},
		destroy() {
			unwatch();
			view.destroy();
		},
	};
};
