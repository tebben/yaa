// Keeps focus in a popup's one text field: a press elsewhere does not take
// it, and what takes it all the same, as an editor does, gives it back.
// `found` is told the field, and undefined once it is gone.
export const keepFocus =
	(found: (field: HTMLInputElement | undefined) => void) =>
	(popup: HTMLElement) => {
		const field = popup.querySelector("input");
		if (field === null) return;
		const press = (event: MouseEvent) => {
			if (event.target !== field) event.preventDefault();
		};
		const back = (event: FocusEvent) => {
			if (event.target !== field) field.focus();
		};
		popup.addEventListener("mousedown", press);
		popup.addEventListener("focusin", back);
		found(field);
		field.focus();
		return () => {
			popup.removeEventListener("mousedown", press);
			popup.removeEventListener("focusin", back);
			found(undefined);
		};
	};
