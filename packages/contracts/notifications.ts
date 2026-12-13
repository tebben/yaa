// OS notifications for worktrees that need you
// (docs/spec/11-platform-services.md,
// docs/decisions/0126-os-notifications.md). Core decides what to notify,
// Electron main shows it, and the window plays its sound.
import * as z from "zod";
import { yaaLink } from "./links.ts";
import { STATE_LABELS, worktreeState } from "./worktree-state.ts";

// What notifies: a worktree entering one of four states, its request's
// checks finishing, or a plugin posting one.
export const notificationEvent = z.enum([
	"attention",
	"error",
	"unread",
	"done",
	"checks",
	"plugin",
]);

export type NotificationEvent = z.infer<typeof notificationEvent>;

// What each event is called on the settings pages.
export const EVENT_LABELS: Record<NotificationEvent, string> = {
	attention: STATE_LABELS.attention,
	error: STATE_LABELS.error,
	unread: STATE_LABELS.unread,
	done: STATE_LABELS.done,
	checks: "Checks finished",
	plugin: "From plugins",
};

// The sounds the window makes in code, and none.
export const notificationSound = z.enum([
	"chime",
	"pop",
	"blip",
	"yap",
	"none",
]);

export type NotificationSound = z.infer<typeof notificationSound>;

export const SOUND_LABELS: Record<NotificationSound, string> = {
	chime: "Chime",
	pop: "Pop",
	blip: "Blip",
	yap: "Yap",
	none: "None",
};

// A notification core asks main to show. One per `key` shows at a time: a
// new one replaces the last. A click brings yaa to the front and opens
// `link`. `state` colours the icon's ring; without it the ring keeps the
// brand's colour.
export const notification = z.object({
	key: z.string(),
	title: z.string(),
	body: z.string(),
	link: yaaLink.optional(),
	state: worktreeState.optional(),
});

export type Notification = z.infer<typeof notification>;

// Whether notifications are snoozed: `null` when not, and with no `until`
// until they are resumed.
export const notificationsState = z.object({
	snoozed: z.object({ until: z.number().optional() }).nullable(),
});

export type NotificationsState = z.infer<typeof notificationsState>;

export const notificationRequests = {
	"notifications.get": { params: z.object({}), result: notificationsState },
	// Snoozes for so many minutes, or without them until resumed.
	"notifications.snooze": {
		params: z.object({ minutes: z.number().int().positive().optional() }),
		result: z.object({}),
	},
	"notifications.resume": { params: z.object({}), result: z.object({}) },
};

export const notificationEvents = {
	"notifications.changed": notificationsState,
	// A notification showed: the window plays the sound.
	"notifications.shown": z.object({
		sound: notificationSound,
		// From 0 to 100.
		volume: z.number(),
	}),
	// A notification was clicked, or the OS handed yaa a link: the window
	// opens it.
	"links.opened": z.object({ link: yaaLink }),
};
