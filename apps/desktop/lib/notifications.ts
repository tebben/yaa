import { readFileSync } from "node:fs";
import type { Notification as Shown } from "@yaa/contracts/notifications";
import type { WorktreeState } from "@yaa/contracts/worktree-state";
import { type TokenName, tokenValues } from "@yaa/ui/tokens";
import {
	app,
	type BrowserWindow,
	type NativeImage,
	Notification,
	nativeImage,
} from "electron";
import { hexRgb, recolourRing } from "../ring-colour.ts";

// The icon's colours: its ring is the brand mark's (docs/design/brand/
// mark.svg), on the icon's dark square.
const RING = hexRgb("#8fa0e8");
const BACKGROUND = hexRgb("#0b0d12");
// How wide the icon is drawn; servers scale it to their own size.
const ICON_SIZE = 128;

// The colour of each state in the yaa theme; Unread reply shares Needs
// attention's (docs/design/ui.md).
const STATE_TOKENS: Record<WorktreeState, TokenName> = {
	attention: "color-state-attention",
	unread: "color-state-attention",
	error: "color-state-error",
	running: "color-state-running",
	done: "color-state-done",
	idle: "color-state-idle",
};

type NotificationsOptions = {
	// The app icon.
	icon: string;
	window(): BrowserWindow | undefined;
	// A notification was clicked, after the window came to the front, with
	// its link when it has one.
	onClick(link: string | undefined): void;
};

// Brings the window to the front. On Wayland a window takes the focus only
// with an activation token, which Electron does not take from a
// notification's click; a window shown again is new to the compositor, which
// focuses it (docs/decisions/0126-os-notifications.md).
const bringToFront = (window: BrowserWindow) => {
	if (process.platform === "linux") window.hide();
	window.show();
	if (window.isMinimized()) window.restore();
	window.focus();
};

// Shows the notifications core asks for, at most one per key, with the app
// icon's ring in the state's colour; flashes the window's frame; and sets
// the app's badge.
export const createNotifications = ({
	icon,
	window,
	onClick,
}: NotificationsOptions) => {
	// Kept, so that a click still reaches its handler.
	const shown = new Map<string, Notification>();
	const icons = new Map<WorktreeState | undefined, NativeImage>();

	const iconOf = (state: WorktreeState | undefined) => {
		const made = icons.get(state);
		if (made !== undefined) return made;
		// Read as a file, which works inside the app's archive too.
		const base = nativeImage.createFromBuffer(readFileSync(icon));
		const colour =
			state === undefined ? RING : hexRgb(tokenValues[STATE_TOKENS[state]]);
		// Recoloured at full size, then scaled: scaling first overshoots the
		// ring's colour at its edges, which then reads as no blend of it.
		const image = nativeImage
			.createFromBitmap(
				Buffer.from(
					recolourRing(base.toBitmap(), {
						ring: RING,
						background: BACKGROUND,
						to: colour,
					}),
				),
				base.getSize(),
			)
			.resize({ width: ICON_SIZE, quality: "best" });
		icons.set(state, image);
		return image;
	};

	return {
		show({ key, title, body, link, state }: Shown, flash: boolean) {
			shown.get(key)?.close();
			const notification = new Notification({
				title,
				body,
				icon: iconOf(state),
			});
			notification.on("click", () => {
				const front = window();
				if (front !== undefined) bringToFront(front);
				onClick(link);
			});
			notification.on("close", () => {
				if (shown.get(key) === notification) shown.delete(key);
			});
			shown.set(key, notification);
			notification.show();
			if (flash) window()?.flashFrame(true);
		},
		badge(count: number) {
			app.setBadgeCount(count);
		},
	};
};
