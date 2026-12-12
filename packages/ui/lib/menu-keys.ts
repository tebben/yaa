export type MenuKeyEvent = {
	key: string;
	ctrlKey: boolean;
	altKey: boolean;
	metaKey: boolean;
};

// The arrow a key stands for in a menu, so its lists move as the app's do:
// J and K, Ctrl N and Ctrl P. Undefined for any other key.
export const menuArrow = (
	event: MenuKeyEvent,
): "ArrowDown" | "ArrowUp" | undefined => {
	if (event.altKey || event.metaKey) return undefined;
	const vim = event.key === "j" || event.key === "k";
	const emacs = event.key === "n" || event.key === "p";
	if (vim === event.ctrlKey || !(vim || emacs)) return undefined;
	return event.key === "j" || event.key === "n" ? "ArrowDown" : "ArrowUp";
};

// The arrow a key stands for in a two-axis menu: H, J, K and L, plus Ctrl N
// and Ctrl P. Undefined for any other key.
export const menuDirection = (
	event: MenuKeyEvent,
): "ArrowLeft" | "ArrowRight" | "ArrowDown" | "ArrowUp" | undefined => {
	const vertical = menuArrow(event);
	if (vertical !== undefined) return vertical;
	if (event.ctrlKey || event.altKey || event.metaKey) return undefined;
	if (event.key === "h") return "ArrowLeft";
	if (event.key === "l") return "ArrowRight";
	return undefined;
};
