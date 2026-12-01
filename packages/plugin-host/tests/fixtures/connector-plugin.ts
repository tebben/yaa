import { defineProtocol } from "@yaa/contracts/protocol";
import { ConnectorError, type PluginBackend } from "@yaa/plugin-api";
import * as z from "zod";

const echoProtocol = defineProtocol({
	requests: {
		"conn.echo": {
			params: z.object({ text: z.string() }),
			result: z.object({ echoed: z.string() }),
		},
	},
	events: {},
});

export const activate: PluginBackend["activate"] = ({
	commands,
	connectors,
	secrets,
	storage,
}) => {
	connectors.register("conn", {
		detect: async () => ({ installed: true, version: "1.0.0" }),
		async authStatus() {
			const token = await secrets.get("token");
			const account = await storage.get("account");
			if (token === undefined || typeof account !== "string") {
				return { state: "signed-out", how: "Enter token" };
			}
			return { state: "connected", account };
		},
		async signIn(values) {
			const token = values["token"];
			if (!token) throw new Error("Missing token");
			await secrets.set("token", token);
			await storage.set("account", "alice");
			return { state: "connected", account: "alice" };
		},
		async signOut() {
			await secrets.delete("token");
			await storage.set("account", undefined);
			return { state: "signed-out", how: "Enter token" };
		},
		protocol: echoProtocol,
		handlers: {
			"conn.echo": async ({ text }) => {
				if (text === "limit") {
					throw new ConnectorError("rate-limit", "Slow down", 5000);
				}
				return { echoed: text };
			},
		},
	});

	commands.register("conn.read", async () => {
		const reply = await connectors.call("conn", echoProtocol, "conn.echo", {
			text: "hi",
		});
		if (reply.echoed !== "hi") throw new Error("Mismatch");
	});
};
