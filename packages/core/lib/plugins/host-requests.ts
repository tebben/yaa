import type { PluginCoreProtocol } from "@yaa/contracts/plugin-host-protocol";
import type { Handlers } from "@yaa/contracts/server";
import type { HostPrograms } from "../machine/host-programs.ts";
import type { MachineFiles } from "../machine/machine.ts";

type HostRequest = "host.find" | "host.run" | "host.read" | "host.readDir";

// What a plugin asks of an SSH host, for a provider whose agent runs there
// (docs/spec/03-plugins.md). `on` rejects for a host no listed project is on.
export const createHostRequests = (
	on: (host: string) => {
		programs: HostPrograms;
		files: Pick<MachineFiles, "read" | "list" | "stat">;
	},
): Pick<Handlers<PluginCoreProtocol>, HostRequest> => ({
	"host.find": async ({ host, name }) => ({
		path: (await on(host).programs.find(name)) ?? null,
	}),
	"host.run": ({ host, path, args, ...options }) =>
		on(host).programs.run(path, args, options),
	"host.read": async ({ host, path }) => {
		const { programs, files } = on(host);
		const bytes = await files.read(programs.resolved(path));
		return { base64: bytes?.toString("base64") ?? null };
	},
	"host.readDir": async ({ host, path }) => {
		const { programs, files } = on(host);
		const folder = programs.resolved(path);
		const listed = (await files.list(folder)) ?? [];
		// A link counts as what it points to, as skill folders often are.
		const entries = await Promise.all(
			listed.map(async ({ name, kind }) => ({
				name,
				folder:
					kind === "link"
						? (await files.stat(`${folder}/${name}`))?.kind === "folder"
						: kind === "folder",
			})),
		);
		return { entries };
	},
});
