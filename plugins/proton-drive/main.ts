import { filesProtocol } from "@yaa/contracts/files";
import type { PluginBackend } from "@yaa/plugin-api";
import { createProtonDrive } from "./lib/drive-client.ts";

export const activate: PluginBackend["activate"] = ({
	connectors,
	programs,
}) => {
	const drive = createProtonDrive(programs);
	connectors.register("proton-drive", {
		detect: drive.detect,
		authStatus: drive.authStatus,
		protocol: filesProtocol,
		handlers: drive.handlers,
	});
};
