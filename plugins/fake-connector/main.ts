import { gitIssuesProtocol } from "@yaa/contracts/issue-tracker";
import { defineProtocol } from "@yaa/contracts/protocol";
import { sourceControlProtocol } from "@yaa/contracts/source-control";
import {
	type ConnectorAuthStatus,
	ConnectorError,
	type PluginBackend,
} from "@yaa/plugin-api";
import { createScriptedStore } from "./lib/scripted-store.ts";

const fakeProtocol = defineProtocol({
	requests: {
		...sourceControlProtocol.requests,
		...gitIssuesProtocol.requests,
	},
	events: {},
});

const STORAGE_KEY = "connected";
const CONNECTED_HOST = {
	host: "demo.local",
	account: "demo-user",
	state: "connected" as const,
};

export const activate: PluginBackend["activate"] = ({
	connectors,
	storage,
}) => {
	const store = createScriptedStore();

	const isConnected = async () => {
		const saved = await storage.get(STORAGE_KEY);
		return saved !== false;
	};

	const authState = async (): Promise<ConnectorAuthStatus> =>
		(await isConnected())
			? {
					state: "connected",
					account: "demo-user",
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

	connectors.register("fake-connector", {
		detect: async () => ({ installed: true, version: "0.1.0" }),
		authStatus: authState,
		async signIn() {
			await storage.set(STORAGE_KEY, true);
			return authState();
		},
		async signOut() {
			await storage.set(STORAGE_KEY, false);
			return authState();
		},
		protocol: fakeProtocol,
		handlers: {
			"sc.listRequests": wrap(store["sc.listRequests"]),
			"sc.getRequest": wrap(store["sc.getRequest"]),
			"sc.createRequest": wrap(store["sc.createRequest"]),
			"sc.markReady": wrap(store["sc.markReady"]),
			"sc.mergeRequest": wrap(store["sc.mergeRequest"]),
			"sc.getJobLog": wrap(store["sc.getJobLog"]),
			"sc.getReviewComments": wrap(store["sc.getReviewComments"]),
			"issues.resolveId": wrap(store["issues.resolveId"]),
			"issues.get": wrap(store["issues.get"]),
			"issues.list": wrap(store["issues.list"]),
			"issues.comment": wrap(store["issues.comment"]),
			"issues.setState": wrap(store["issues.setState"]),
			"issues.assign": wrap(store["issues.assign"]),
			"issues.edit": wrap(store["issues.edit"]),
		},
	});
};
