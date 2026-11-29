// The arrow a key stands for in a menu, so its lists move as the app's do:
// J and K, Ctrl N and Ctrl P. Undefined for any other key.
export const menuArrow = (event: {
	key: string;
	ctrlKey: boolean;
	altKey: boolean;
	metaKey: boolean;
}): "ArrowDown" | "ArrowUp" | undefined => {
	if (event.altKey || event.metaKey) return undefined;
	const vim = event.key === "j" || event.key === "k";
	const emacs = event.key === "n" || event.key === "p";
	if (vim === event.ctrlKey || !(vim || emacs)) return undefined;
	return event.key === "j" || event.key === "n" ? "ArrowDown" : "ArrowUp";
};

// A menu's key handler: a key that stands for an arrow is sent on as that
// arrow, which the menu already follows.
export const arrowLikeKeys = (event: KeyboardEvent) => {
	const arrow = menuArrow(event);
	if (arrow === undefined) return;
	event.preventDefault();
	event.stopPropagation();
	event.target?.dispatchEvent(
		new KeyboardEvent("keydown", {
			key: arrow,
			bubbles: true,
			cancelable: true,
		}),
	);
};
