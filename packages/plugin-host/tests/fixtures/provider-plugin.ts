// A provider whose agent is the `agent` program of the machine it is asked
// about.
import type { PluginBackend } from "@yaa/plugin-api";

export const activate: PluginBackend["activate"] = ({ providers }) => {
	providers.register("there", {
		detect: ({ machine }) =>
			machine.programs.detect("agent", {
				parseVersion: (stdout) => stdout.trim() || undefined,
				missing: "No agent",
			}),
		async authStatus({ machine }) {
			const account = await machine.userFiles.read("~/.agent/account");
			return account === undefined
				? { state: "signed-out" }
				: { state: "signed-in", account };
		},
		async spawn({ machine }) {
			const command = await machine.programs.find("agent");
			if (command === undefined) throw new Error("No agent");
			return { run: "command", command };
		},
		async discover({ machine }) {
			const skills = await machine.userFiles.readDir("~/.agent/skills");
			return {
				mcpServers: [],
				skills: skills.map(({ name }) => ({
					name,
					level: "user",
					source: "~/.agent/skills",
					active: true,
				})),
			};
		},
	});
};
