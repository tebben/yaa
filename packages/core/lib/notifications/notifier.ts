import { linkText, type YaaLink } from "@yaa/contracts/links";
import type {
	Notification,
	NotificationEvent,
	NotificationSound,
	NotificationsState,
} from "@yaa/contracts/notifications";
import type { Project } from "@yaa/contracts/projects";
import type { ChangeRequest } from "@yaa/contracts/source-control";
import {
	type StateDetail,
	type WorktreeState,
	waiting,
} from "@yaa/contracts/worktree-state";
import { finishedChecks, type SeenChecks } from "./finished-checks.ts";
import {
	checksNotice,
	type Notice,
	type NoticePlace,
	STATE_EVENTS,
	stateNotice,
} from "./notices.ts";

export type NotificationSoundChoice = {
	sound: NotificationSound;
	volume: number;
};

type NotifierOptions = {
	projects(): readonly Project[];
	// Those of worktrees that are not idle.
	states(): Partial<Record<string, WorktreeState>>;
	details(): Partial<Record<string, StateDetail>>;
	// Whether anything notifies, and the badge counts.
	on(): boolean;
	// Whether the event notifies for the worktree, and its sound, as the
	// settings in use there say; without one, as settings.json says.
	enabled(event: NotificationEvent, worktree?: string): boolean;
	sound(event: NotificationEvent, worktree?: string): NotificationSoundChoice;
	// Has main show it, replacing the last with its key.
	show(notification: Notification): void;
	// Tells the window, which plays the sound.
	shown(sound: NotificationSoundChoice): void;
	// Sets the app's badge to the worktrees waiting on you.
	badge(count: number): void;
	// The snooze began or ended.
	changed(state: NotificationsState): void;
	now?: () => number;
};

const MINUTE_MS = 60_000;

// What a plugin posts (docs/spec/03-plugins.md). One per `key` of the
// plugin shows at a time; without a link, a click only brings yaa to the
// front.
export type PluginNotice = {
	title: string;
	body: string;
	// A yaa link's text.
	link?: string | undefined;
	key?: string | undefined;
};

// Where a workflow's run shows: its page in the Workflows section.
const runLink = (run: string): YaaLink => ({
	kind: "section",
	section: "workflows",
	path: `run/${encodeURIComponent(run)}`,
});

// Decides what notifies (docs/spec/11-platform-services.md): a worktree
// entering Needs attention, Error, Unread reply or Ready to finish, or its
// request's checks finishing, while notifications are on and not snoozed
// and the window is not in front. States at the start, and changes while
// quiet, never notify later.
export const createNotifier = ({
	projects,
	states,
	details,
	on,
	enabled,
	sound,
	show,
	shown,
	badge,
	changed,
	now = Date.now,
}: NotifierOptions) => {
	// Until main says otherwise, so that nothing shows before it does.
	let focused = true;
	let snoozed: NotificationsState["snoozed"] = null;
	let wake: ReturnType<typeof setTimeout> | undefined;
	let before = states();
	let checks = new Map<string, SeenChecks>();
	let count: number | undefined;

	const place = (worktree: string) => {
		for (const project of projects()) {
			const found = project.worktrees.find(({ id }) => id === worktree);
			if (found !== undefined) return { project, worktree: found };
		}
		return undefined;
	};

	const quiet = () => focused || snoozed !== null || !on();

	// Notifies of a worktree, and opens it on a click unless `link` says
	// where else.
	const notify = (
		event: NotificationEvent,
		worktree: string,
		notice: (place: NoticePlace) => Notice,
		link: YaaLink = { kind: "worktree", worktree },
	) => {
		if (quiet()) return;
		const found = place(worktree);
		if (found === undefined || found.worktree.archived) return;
		if (!enabled(event, worktree)) return;
		show({
			key: linkText({ kind: "worktree", worktree }),
			link: linkText(link),
			...notice({ project: found.project.name, branch: found.worktree.branch }),
		});
		shown(sound(event, worktree));
	};

	const updateBadge = (all: Partial<Record<string, WorktreeState>>) => {
		const worktrees = projects().flatMap((project) => project.worktrees);
		const next = on() ? waiting(worktrees, all, undefined).count : 0;
		if (next === count) return;
		count = next;
		badge(next);
	};

	const setSnooze = (next: NotificationsState["snoozed"]) => {
		clearTimeout(wake);
		snoozed = next;
		if (next?.until !== undefined) {
			wake = setTimeout(() => setSnooze(null), next.until - now());
		}
		changed({ snoozed });
	};

	updateBadge(before);

	return {
		// Main says whether the window is in front.
		focus(next: boolean) {
			focused = next;
		},
		// The states, the projects and worktrees, or the settings changed.
		update() {
			const after = states();
			const why = details();
			for (const [worktree, state] of Object.entries(after)) {
				if (state === undefined || before[worktree] === state) continue;
				const event = STATE_EVENTS[state];
				if (event === undefined) continue;
				notify(event, worktree, (where) =>
					stateNotice(where, state, why[worktree]),
				);
			}
			before = after;
			updateBadge(after);
		},
		// A project's requests, as core just listed them.
		listed(project: Project, requests: readonly ChangeRequest[]) {
			const next = finishedChecks(checks, project, requests);
			checks = next.seen;
			for (const { worktree, checks: jobs } of next.finished) {
				notify("checks", worktree, (where) => checksNotice(where, jobs));
			}
		},
		// A workflow's Notify step, which shows as its worktree needing
		// attention does and opens the run's page (docs/spec/10-workflows.md).
		message(run: string, worktree: string, title: string, body: string) {
			notify(
				"attention",
				worktree,
				() => ({ title, body, state: "attention" }),
				runLink(run),
			);
		},
		// A plugin's notification, which From plugins turns off.
		post(plugin: string, { title, body, link, key }: PluginNotice) {
			if (quiet() || !enabled("plugin")) return;
			show({
				key: `plugin/${plugin}/${key ?? ""}`,
				title,
				body,
				...(link === undefined ? {} : { link }),
			});
			shown(sound("plugin"));
		},
		// For so many minutes, or without them until resumed.
		snooze(minutes: number | undefined) {
			setSnooze(
				minutes === undefined ? {} : { until: now() + minutes * MINUTE_MS },
			);
		},
		resume() {
			setSnooze(null);
		},
		state: (): NotificationsState => ({ snoozed }),
	};
};

export type Notifier = ReturnType<typeof createNotifier>;
