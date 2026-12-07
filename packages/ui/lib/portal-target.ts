// Where a popup opened from `trigger` is put: inside the open modal dialog
// the trigger is in, since the dialog is in the browser's top layer and would
// cover anything outside it, and in the body otherwise.
export const portalTarget = (trigger: Element | null): Element | string =>
	trigger?.closest("dialog[open]") ?? "body";
