// Entry of the core process, forked by Electron main as a utilityProcess
// (docs/decisions/0018-core-transport-messageport.md).
import type { KeyringStatus } from "@yaa/contracts/connectors";
import {
	type FromCoreMessage,
	type PickTarget,
	toCoreMessage,
} from "@yaa/contracts/process-control";
import { fromMessagePortMain } from "@yaa/contracts/protocol";
import { type Core, startCore } from "./lib/start-core.ts";
import type { SecretCipher } from "./lib/storage/secret-store.ts";

const parent = process.parentPort;
let core: Core | undefined;
// Picks waiting for main's answer, by id.
const picks = new Map<number, (paths: string[]) => void>();
let nextPick = 0;

const secretStatuses = new Map<number, (status: KeyringStatus) => void>();
const secretValues = new Map<
	number,
	{ resolve(value: string): void; reject(error: Error): void }
>();
let nextSecret = 0;

const send = (message: FromCoreMessage) => parent.postMessage(message);

const pick = (target: PickTarget) =>
	new Promise<string[]>((resolve) => {
		const id = nextPick++;
		picks.set(id, resolve);
		send({ kind: "pick", id, target });
	});

const secrets: SecretCipher = {
	status: () =>
		new Promise<KeyringStatus>((resolve) => {
			const id = nextSecret++;
			secretStatuses.set(id, resolve);
			send({ kind: "secret-status", id });
		}),
	encrypt: (plain) =>
		new Promise<string>((resolve, reject) => {
			const id = nextSecret++;
			secretValues.set(id, { resolve, reject });
			send({ kind: "secret-encrypt", id, plain });
		}),
	decrypt: (cipher) =>
		new Promise<string>((resolve, reject) => {
			const id = nextSecret++;
			secretValues.set(id, { resolve, reject });
			send({ kind: "secret-decrypt", id, cipher });
		}),
};

const started = (): Core => {
	if (core === undefined) throw new Error("Message before start");
	return core;
};

parent.on("message", (event) => {
	const message = toCoreMessage.parse(event.data);
	switch (message.kind) {
		case "start": {
			if (core !== undefined) throw new Error("Started twice");
			core = startCore({
				dataDir: message.dataDir,
				logDir: message.logDir,
				pluginsDir: message.pluginsDir,
				devPluginsDir: message.devPluginsDir,
				userPluginsDir: message.userPluginsDir,
				pluginBuild: message.pluginBuild,
				mcpBridge: message.mcpBridge,
				ripgrepPath: message.ripgrepPath,
				vecExtension: message.vecExtension,
				dev: message.dev,
				requestChild: (child, id) => send({ kind: "start-child", child, id }),
				stopChild: (child) => send({ kind: "stop-child", child }),
				pick,
				reveal: (path, open) => send({ kind: "reveal", path, open }),
				copy: (text) => send({ kind: "copy", text }),
				notify: (notification, flash) =>
					send({ kind: "notify", notification, flash }),
				badge: (count) => send({ kind: "badge", count }),
				secrets,
				checkForUpdate: () => send({ kind: "check-for-update" }),
				installUpdate: () => send({ kind: "install-update" }),
			});
			send({ kind: "ready" });
			return;
		}
		case "connect": {
			const [port] = event.ports;
			if (port === undefined) throw new Error("connect without a port");
			started().connect(fromMessagePortMain(port));
			return;
		}
		case "child": {
			const [port] = event.ports;
			if (port === undefined)
				throw new Error(`${message.child} without a port`);
			started().attachChild(
				message.child,
				fromMessagePortMain(port),
				message.id,
			);
			return;
		}
		case "log":
			started().log(message.record);
			return;
		case "update":
			started().reportUpdate(message.state);
			return;
		case "window-focus":
			started().windowFocus(message.focused);
			return;
		case "notification-clicked":
			started().notificationClicked(message.worktree);
			return;
		case "picked":
			picks.get(message.id)?.(message.paths);
			picks.delete(message.id);
			return;
		case "secret-status-result":
			secretStatuses.get(message.id)?.({
				available: message.available,
				backend: message.backend,
			});
			secretStatuses.delete(message.id);
			return;
		case "secret-ok":
			secretValues.get(message.id)?.resolve(message.value);
			secretValues.delete(message.id);
			return;
		case "secret-error":
			secretValues.get(message.id)?.reject(new Error(message.error));
			secretValues.delete(message.id);
			return;
	}
});
