// Keeps focus on a popup's text field or its list: a press elsewhere does not
// move it, and what takes it all the same, as an editor does, gives it back.
// `found` is told the field, and undefined once it is gone.
export const keepFocus =
	(found: (field: HTMLInputElement | undefined) => void) =>
	(popup: HTMLElement) => {
		const field = popup.querySelector("input");
		if (field === null) return;
		let held: HTMLElement = field;
		const press = (event: MouseEvent) => {
			if (event.target !== field) event.preventDefault();
		};
		const back = ({ target }: FocusEvent) => {
			if (
				target instanceof HTMLElement &&
				(target === field || target.role === "listbox")
			) {
				held = target;
			} else (held.isConnected ? held : field).focus();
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
