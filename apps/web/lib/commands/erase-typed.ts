// Takes back the character just typed before the caret of a text field, as
// Backspace would, when it is `char`. False when the field has something
// else there, or cannot say where its caret is.
export const eraseTyped = (target: EventTarget | null, char: string) => {
	if (
		!(
			target instanceof HTMLInputElement ||
			target instanceof HTMLTextAreaElement
		)
	) {
		return false;
	}
	const caret = target.selectionStart;
	if (
		caret === null ||
		caret !== target.selectionEnd ||
		target.value[caret - 1] !== char
	) {
		return false;
	}
	// The one way to edit a field that keeps its undo history and tells its
	// listeners, as typing does.
	return document.execCommand("delete");
};
