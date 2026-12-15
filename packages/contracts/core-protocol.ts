import * as z from "zod";
import { agentEvents, agentRequests } from "./agent-protocol.ts";
import { annotationEvents, annotationRequests } from "./annotations.ts";
import { botEvents, botRequests } from "./bots.ts";
import { connectorEvents, connectorRequests } from "./connector-protocol.ts";
import { doctorRequests } from "./doctor.ts";
import { gitEvents, gitRequests } from "./git-protocol.ts";
import { kbAppRequests, kbEvents, kbRequests } from "./kb-protocol.ts";
import { keybindingsState } from "./keybindings.ts";
import { defineProtocol } from "./lib/define.ts";
import { logLevel, numberedLogRecord } from "./log.ts";
import { menuWidth } from "./menu.ts";
import { modelServerEvents, modelServerRequests } from "./model-servers.ts";
import { newIssueRequests } from "./new-issue.ts";
import { notificationEvents, notificationRequests } from "./notifications.ts";
import { pluginEvent } from "./plugin-host-protocol.ts";
import { pluginId } from "./plugin-manifest.ts";
import { pluginsState } from "./plugins.ts";
import { kbCommandState, serviceState } from "./process-control.ts";
import { projectEvents, projectRequests } from "./project-protocol.ts";
import { place } from "./projects.ts";
import { reviewEvents, reviewRequests } from "./review.ts";
import { settingChange, settingsState } from "./settings.ts";
import { terminalEvents, terminalRequests } from "./terminal-protocol.ts";
import { themeEvents, themeRequests } from "./themes.ts";
import { updateEvents, updateRequests } from "./updates.ts";
import { usageEvents, usageRequests } from "./usage-protocol.ts";
import { projectViews, view } from "./views.ts";
import { workflowEvents, workflowRequests } from "./workflow-run.ts";
import { worktreeEvents, worktreeRequests } from "./worktree-protocol.ts";

// Requests and events between the core and the renderer. The app's own are
// here; each other domain has a file of its own. The plugin host has its own
// protocol (plugin-host-protocol.ts).
export const coreProtocol = defineProtocol({
	requests: {
		...projectRequests,
		...terminalRequests,
		...agentRequests,
		...annotationRequests,
		...reviewRequests,
		...worktreeRequests,
		...gitRequests,
		...updateRequests,
		...usageRequests,
		...modelServerRequests,
		...kbRequests,
		...kbAppRequests,
		...connectorRequests,
		...newIssueRequests,
		...notificationRequests,
		...workflowRequests,
		...botRequests,
		...doctorRequests,
		...themeRequests,
		// The lines core keeps, of every process and level, oldest first;
		// `logs.added` carries each line from `next` on.
		"logs.recent": {
			params: z.object({}),
			result: z.object({
				records: z.array(numberedLogRecord),
				next: z.number(),
			}),
		},
		// A line from the renderer, logged with its source.
		"logs.write": {
			params: z.object({ level: logLevel, message: z.string() }),
			result: z.object({}),
		},
		// Quits yaa and stops its core, which otherwise runs on when the
		// background setting keeps it.
		"app.quit": { params: z.object({}), result: z.object({}) },
		// How the core runs, and the yaa-kb command.
		"service.state": { params: z.object({}), result: serviceState },
		// Installs yaa-kb in ~/.local/bin.
		"service.installKbCommand": {
			params: z.object({}),
			result: kbCommandState,
		},
		"settings.get": { params: z.object({}), result: settingsState },
		// Writes one setting to settings.json; its default takes it out. Rejects
		// a value its schema rejects, and a file that does not parse, which it
		// leaves for the user to fix.
		"settings.set": { params: settingChange, result: z.object({}) },
		"keybindings.get": { params: z.object({}), result: keybindingsState },
		// A project's views, which all its worktrees share.
		"views.get": {
			params: z.object({ project: z.string() }),
			result: projectViews,
		},
		// Replaces the project's list of views.
		"views.save": {
			params: z.object({ project: z.string(), views: z.array(view) }),
			result: z.object({}),
		},
		// A project's overview layout, the renderer's serialized dock as text;
		// null before the first save or when reset.
		"overview.get": {
			params: z.object({ project: z.string() }),
			result: z.object({ layout: z.string().nullable() }),
		},
		"overview.save": {
			params: z.object({ project: z.string(), layout: z.string().nullable() }),
			result: z.object({}),
		},
		// The view a worktree shows, to show it again.
		"views.activate": {
			params: z.object({ worktree: z.string(), view: z.string() }),
			result: z.object({}),
		},
		// Where the window was when it last moved, to open there again; null
		// before it first did.
		"place.get": {
			params: z.object({}),
			result: z.object({ place: place.nullable() }),
		},
		// Saving a worktree's place records that the user opened it.
		"place.save": { params: place, result: z.object({}) },
		// When the user last opened each worktree, in epoch milliseconds; one
		// not opened since this was first recorded is not listed.
		"place.visits": {
			params: z.object({}),
			result: z.object({ visits: z.record(z.string(), z.number()) }),
		},
		"menu.getWidth": {
			params: z.object({}),
			result: z.object({ width: menuWidth.nullable() }),
		},
		"menu.saveWidth": {
			params: z.object({ width: menuWidth }),
			result: z.object({}),
		},
		// The projects folded in the left menu; a project not listed is
		// expanded.
		"menu.getFolded": {
			params: z.object({}),
			result: z.object({ projects: z.array(z.string()) }),
		},
		"menu.saveFolded": {
			params: z.object({ project: z.string(), folded: z.boolean() }),
			result: z.object({}),
		},
		// The scenes open over the window, by id, to open again at start.
		"scenes.getOpen": {
			params: z.object({}),
			result: z.object({ ids: z.array(z.string()) }),
		},
		"scenes.saveOpen": {
			params: z.object({ ids: z.array(z.string()) }),
			result: z.object({}),
		},
		// The system's folder picker, shown by Electron main: the folder
		// chosen, or null when cancelled. With `repository`, it is titled for
		// adding a project.
		"dialog.pickFolder": {
			params: z.object({ repository: z.boolean().default(false) }),
			result: z.object({ path: z.string().nullable() }),
		},
		// The same dialog for files, any number of them; none when cancelled.
		"dialog.pickFiles": {
			params: z.object({}),
			result: z.object({ paths: z.array(z.string()) }),
		},
		// Puts text on the system's clipboard, through Electron main: web
		// content has no permission to (docs/spec/00-overview.md).
		"clipboard.write": {
			params: z.object({ text: z.string() }),
			result: z.object({}),
		},
		// The plugins core loaded, with their status, errors and refused folders.
		"plugins.list": {
			params: z.object({}),
			result: pluginsState,
		},
		// Runs a plugin's command in the plugin host, activating it first.
		"plugins.runCommand": {
			params: z.object({ command: z.string() }),
			result: z.object({}),
		},
		// The window loaded a plugin's UI, or `error` says why it failed to
		// load or render. Core tells it to whoever writes the plugin.
		"plugins.reportUi": {
			params: z.object({ plugin: pluginId, error: z.string().optional() }),
			result: z.object({}),
		},
		// A request from a plugin's UI to its backend, activating it first.
		"plugins.call": {
			params: z.object({
				plugin: pluginId,
				method: z.string(),
				params: z.unknown(),
			}),
			result: z.object({ result: z.unknown() }),
		},
		// App-wide plugin storage, shared across the app without a worktree.
		"plugins.storageGet": {
			params: z.object({ plugin: pluginId, key: z.string() }),
			result: z.object({ value: z.string().nullable() }),
		},
		"plugins.storageSet": {
			params: z.object({
				plugin: pluginId,
				key: z.string(),
				value: z.string().nullable(),
			}),
			result: z.object({}),
		},
		// What a plugin keeps for a project, as it does for a worktree. A null
		// value removes the key.
		"projectStorage.get": {
			params: z.object({
				plugin: pluginId,
				project: z.string(),
				key: z.string().min(1),
			}),
			result: z.object({ value: z.string().nullable() }),
		},
		"projectStorage.set": {
			params: z.object({
				plugin: pluginId,
				project: z.string(),
				key: z.string().min(1),
				value: z.string().nullable(),
			}),
			result: z.object({}),
		},
	},
	events: {
		...projectEvents,
		...terminalEvents,
		...agentEvents,
		...annotationEvents,
		...reviewEvents,
		...worktreeEvents,
		...gitEvents,
		...updateEvents,
		...usageEvents,
		...modelServerEvents,
		...kbEvents,
		...connectorEvents,
		...notificationEvents,
		...workflowEvents,
		...botEvents,
		...themeEvents,
		"logs.added": numberedLogRecord,
		"plugins.event": pluginEvent,
		// The plugin list, revision, errors or host status changed.
		"plugins.changed": pluginsState,
		// The plugin host went away: what plugin backends held, such as file
		// watches, went with it.
		"plugins.reset": z.object({}),
		// Sent when a save changes what the file resolves to.
		"settings.changed": settingsState,
		"keybindings.changed": keybindingsState,
	},
});

export type CoreProtocol = typeof coreProtocol;
