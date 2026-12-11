// The character before the caret of a text field, as an input, a text area
// or editable content such as the chat's prompt has it; undefined when text
// is selected or the field cannot say where its caret is.
const typedBefore = (field: HTMLElement): string | undefined => {
	if (
		field instanceof HTMLInputElement ||
		field instanceof HTMLTextAreaElement
	) {
		const caret = field.selectionStart;
		if (caret === null || caret !== field.selectionEnd) return undefined;
		return field.value[caret - 1];
	}
	if (!field.isContentEditable) return undefined;
	const selection = field.ownerDocument.getSelection();
	const node = selection?.focusNode;
	if (
		selection === null ||
		!selection.isCollapsed ||
		!(node instanceof Text) ||
		!field.contains(node)
	) {
		return undefined;
	}
	return node.data[selection.focusOffset - 1];
};

// Takes back the character just typed before the caret of a text field, as
// Backspace would, when it is `char`. False when the field has something
// else there, or cannot say where its caret is.
export const eraseTyped = (target: EventTarget | null, char: string) => {
	if (!(target instanceof HTMLElement) || typedBefore(target) !== char) {
		return false;
	}
	// The one way to edit a field that keeps its undo history and tells its
	// listeners, as typing does.
	return document.execCommand("delete");
};
