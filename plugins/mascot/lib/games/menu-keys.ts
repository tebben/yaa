// Keys in Yap's games menu and hall of fame: shared menu keys (H, J, K, L,
// Ctrl N and Ctrl P), the arrows and WASD, plus form, hall of fame, play and
// close.
import { type MenuKeyEvent, menuDirection } from "@yaa/ui/menu-keys";

export type MenuScreen = "menu" | "hall";

export type MenuAction =
	| "prev-game"
	| "next-game"
	| "prev-tab"
	| "next-tab"
	| "form"
	| "hall"
	| "menu"
	| "play"
	| "close";

export type ArenaKeyEvent = MenuKeyEvent & { code: string };

const DIRECTION_ACTIONS: Readonly<Record<string, MenuAction>> = {
	ArrowUp: "prev-game",
	ArrowDown: "next-game",
	ArrowLeft: "prev-tab",
	ArrowRight: "next-tab",
};

const CODE_ARROWS: Readonly<Record<string, string>> = {
	KeyW: "ArrowUp",
	KeyS: "ArrowDown",
	KeyA: "ArrowLeft",
	KeyD: "ArrowRight",
};

// Whether a menu action repeats while the key is held.
export const menuRepeats = (action: MenuAction) =>
	action === "prev-game" ||
	action === "next-game" ||
	action === "prev-tab" ||
	action === "next-tab";

export const menuAction = (
	screen: MenuScreen,
	event: ArenaKeyEvent,
): MenuAction | undefined => {
	if (screen === "hall") {
		if (event.ctrlKey || event.altKey || event.metaKey) return undefined;
		if (event.code === "KeyB" || event.code === "KeyM") return "menu";
		if (event.code === "Escape" || event.code === "KeyG") return "close";
		return undefined;
	}
	const direction = menuDirection(event);
	if (direction !== undefined) return DIRECTION_ACTIONS[direction];
	if (event.ctrlKey || event.altKey || event.metaKey) return undefined;
	const move = DIRECTION_ACTIONS[CODE_ARROWS[event.code] ?? event.code];
	if (move !== undefined) return move;
	if (event.code === "KeyF") return "form";
	if (event.code === "KeyB") return "hall";
	if (event.code === "Enter" || event.code === "Space") return "play";
	if (event.code === "Escape" || event.code === "KeyG") return "close";
	return undefined;
};
