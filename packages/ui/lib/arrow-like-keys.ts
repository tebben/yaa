import { menuArrow } from "./menu-keys.ts";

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
