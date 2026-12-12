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
	// A worktree's notification was clicked, after the window came to the
	// front.
	onClick(worktree: string): void;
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

// Shows the notifications core asks for, at most one per worktree, with the
// app icon's ring in the state's colour; flashes the window's frame; and
// sets the app's badge.
export const createNotifications = ({
	icon,
	window,
	onClick,
}: NotificationsOptions) => {
	// Kept, so that a click still reaches its handler.
	const shown = new Map<string, Notification>();
	const icons = new Map<WorktreeState, NativeImage>();

	const iconOf = (state: WorktreeState) => {
		const made = icons.get(state);
		if (made !== undefined) return made;
		// Read as a file, which works inside the app's archive too.
		const base = nativeImage.createFromBuffer(readFileSync(icon));
		const colour = hexRgb(tokenValues[STATE_TOKENS[state]]);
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
		show({ worktree, title, body, state }: Shown, flash: boolean) {
			shown.get(worktree)?.close();
			const notification = new Notification({
				title,
				body,
				icon: iconOf(state),
			});
			notification.on("click", () => {
				const front = window();
				if (front !== undefined) bringToFront(front);
				onClick(worktree);
			});
			notification.on("close", () => {
				if (shown.get(worktree) === notification) shown.delete(worktree);
			});
			shown.set(worktree, notification);
			notification.show();
			if (flash) window()?.flashFrame(true);
		},
		badge(count: number) {
			app.setBadgeCount(count);
		},
	};
};
