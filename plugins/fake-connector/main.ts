import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { filesProtocol } from "@yaa/contracts/files";
import { gitIssuesProtocol } from "@yaa/contracts/issue-tracker";
import { jiraProtocol } from "@yaa/contracts/jira";
import { messagesProtocol } from "@yaa/contracts/messages";
import { defineProtocol } from "@yaa/contracts/protocol";
import { sourceControlProtocol } from "@yaa/contracts/source-control";
import {
	type ConnectorAuthStatus,
	ConnectorError,
	type Detection,
	type PluginBackend,
} from "@yaa/plugin-api";
import { createScriptedDrive } from "./lib/scripted-drive.ts";
import { createScriptedJira } from "./lib/scripted-jira.ts";
import { createScriptedMessages } from "./lib/scripted-messages.ts";
import {
	ACCOUNT,
	createScriptedStore,
	type HeadOf,
} from "./lib/scripted-store.ts";

const fakeProtocol = defineProtocol({
	requests: {
		...sourceControlProtocol.requests,
		...gitIssuesProtocol.requests,
	},
	events: {},
});

const run = promisify(execFile);

// The demo's remote is a folder on disk, so the head a host would report is
// what git says the remote's branch points at.
const pushedHead: HeadOf = async (remoteUrl, branch) => {
	try {
		const { stdout } = await run("git", [
			"ls-remote",
			remoteUrl,
			`refs/heads/${branch}`,
		]);
		return stdout.split(/\s/)[0] || undefined;
	} catch {
		// A remote git cannot read is one without the branch, as for a host
		// that never saw the push.
		return undefined;
	}
};

const STORAGE_KEY = "connected";
const CONNECTED_HOST = {
	host: "demo.local",
	account: ACCOUNT,
	state: "connected" as const,
};

export const activate: PluginBackend["activate"] = ({
	connectors,
	storage,
}) => {
	const store = createScriptedStore(Date.now, pushedHead);

	const isConnected = async () => {
		const saved = await storage.get(STORAGE_KEY);
		return saved !== false;
	};

	const authState = async (): Promise<ConnectorAuthStatus> =>
		(await isConnected())
			? {
					state: "connected",
					account: ACCOUNT,
					hosts: [CONNECTED_HOST],
					details: { Mode: "Scripted dev fixture" },
				}
			: {
					state: "signed-out",
					how: "Click Sign in to enable the scripted demo connector.",
				};

	const wrap = <TParams, TResult>(
		fn: (params: TParams) => TResult | Promise<TResult>,
	) => {
		return async (params: TParams): Promise<TResult> => {
			if (!(await isConnected())) {
				throw new ConnectorError(
					"auth",
					"Fake connector is signed out. Sign in from Settings > Connectors.",
				);
			}
			return fn(params);
		};
	};

	// The fake connectors are signed in and out together.
	const access = {
		detect: async (): Promise<Detection> => ({
			installed: true,
			version: "0.1.0",
		}),
		authStatus: authState,
		async signIn() {
			await storage.set(STORAGE_KEY, true);
			return authState();
		},
		async signOut() {
			await storage.set(STORAGE_KEY, false);
			return authState();
		},
	};

	const jira = createScriptedJira();
	connectors.register("fake-connector.jira", {
		...access,
		protocol: jiraProtocol,
		handlers: {
			"issues.resolveId": wrap(jira["issues.resolveId"]),
			"issues.get": wrap(jira["issues.get"]),
			"issues.changed": wrap(jira["issues.changed"]),
			"issues.createFields": wrap(jira["issues.createFields"]),
			"issues.create": wrap(jira["issues.create"]),
			"issues.search": wrap(jira["issues.search"]),
			"jira.listIssues": wrap(jira["jira.listIssues"]),
			"issues.comment": wrap(jira["issues.comment"]),
			"issues.move": wrap(jira["issues.move"]),
			"issues.scope": wrap(jira["issues.scope"]),
			"issues.assigned": wrap(jira["issues.assigned"]),
			"jira.transition": wrap(jira["jira.transition"]),
			"jira.assign": wrap(jira["jira.assign"]),
			"jira.edit": wrap(jira["jira.edit"]),
			"jira.priorities": wrap(jira["jira.priorities"]),
			"jira.searchUsers": wrap(jira["jira.searchUsers"]),
			"jira.listProjects": wrap(jira["jira.listProjects"]),
		},
	});

	const messages = createScriptedMessages(Date.now);
	connectors.register("fake-connector.teams", {
		...access,
		protocol: messagesProtocol,
		handlers: {
			"messages.channels": wrap(messages["messages.channels"]),
			"messages.threads": wrap(messages["messages.threads"]),
			"messages.reply": wrap(messages["messages.reply"]),
		},
	});

	const drive = createScriptedDrive(Date.now);
	connectors.register("fake-connector.drive", {
		...access,
		protocol: filesProtocol,
		handlers: {
			"files.folders": wrap(drive["files.folders"]),
			"files.list": wrap(drive["files.list"]),
			"files.read": wrap(drive["files.read"]),
			"files.settle": wrap(drive["files.settle"]),
		},
	});

	connectors.register("fake-connector", {
		...access,
		protocol: fakeProtocol,
		handlers: {
			"sc.listRequests": wrap(store["sc.listRequests"]),
			"sc.getRequest": wrap(store["sc.getRequest"]),
			"sc.createRequest": wrap(store["sc.createRequest"]),
			"sc.markReady": wrap(store["sc.markReady"]),
			"sc.mergeRequest": wrap(store["sc.mergeRequest"]),
			"sc.getJobLog": wrap(store["sc.getJobLog"]),
			"sc.fileUrl": wrap(store["sc.fileUrl"]),
			"sc.getReviewComments": wrap(store["sc.getReviewComments"]),
			"sc.submitReview": wrap(store["sc.submitReview"]),
			"sc.replyToThread": wrap(store["sc.replyToThread"]),
			"issues.resolveId": wrap(store["issues.resolveId"]),
			"issues.get": wrap(store["issues.get"]),
			"issues.changed": wrap(store["issues.changed"]),
			"issues.createFields": wrap(store["issues.createFields"]),
			"issues.create": wrap(store["issues.create"]),
			"issues.search": wrap(store["issues.search"]),
			"issues.list": wrap(store["issues.list"]),
			"issues.comment": wrap(store["issues.comment"]),
			"issues.setState": wrap(store["issues.setState"]),
			"issues.move": wrap(store["issues.move"]),
			"issues.scope": wrap(store["issues.scope"]),
			"issues.assigned": wrap(store["issues.assigned"]),
			"issues.assign": wrap(store["issues.assign"]),
			"issues.edit": wrap(store["issues.edit"]),
			"issues.labels": wrap(store["issues.labels"]),
			"issues.setLabels": wrap(store["issues.setLabels"]),
			"issues.assignees": wrap(store["issues.assignees"]),
		},
	});
};
