import { errorMessage } from "@yaa/contracts/errors";
import type { ServiceState } from "@yaa/contracts/process-control";
import type { CoreClient } from "../core-connection.ts";

// What the Background page shows of the core: its process, whether it runs
// on without the window, and the yaa-kb command, which it installs
// (docs/decisions/0018-core-transport-messageport.md).
export const createBackground = (client: CoreClient) => {
	let state = $state.raw<ServiceState | undefined>(undefined);
	let problem = $state<string | undefined>(undefined);
	let busy = $state(false);
	const attempt = async (work: () => Promise<void>) => {
		busy = true;
		try {
			await work();
			problem = undefined;
		} catch (error) {
			problem = errorMessage(error);
		} finally {
			busy = false;
		}
	};
	return {
		get state() {
			return state;
		},
		get problem() {
			return problem;
		},
		get busy() {
			return busy;
		},
		load: () =>
			attempt(async () => {
				state = await client.request("service.state", {});
			}),
		installKbCommand: () =>
			attempt(async () => {
				const kbCommand = await client.request("service.installKbCommand", {});
				if (state !== undefined) state = { ...state, kbCommand };
			}),
		copy: (text: string) =>
			attempt(async () => {
				await client.request("clipboard.write", { text });
			}),
	};
};

export type BackgroundController = ReturnType<typeof createBackground>;

// What an MCP client's configuration names to start yaa-kb's MCP server.
export const mcpConfig = (command: string): string =>
	JSON.stringify(
		{ mcpServers: { "yaa-kb": { command, args: ["mcp"] } } },
		null,
		2,
	);
