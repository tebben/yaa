import { createClient } from "@yaa/contracts/client";
import { pluginHostProtocol } from "@yaa/contracts/plugin-host-protocol";
import { createPortPair } from "@yaa/contracts/port-pair";
import { startPluginHost } from "@yaa/plugin-host/start";
import { expect, it } from "vitest";

it("activates again after a failed activation, from a clean start", async () => {
	const [host, core] = createPortPair();
	startPluginHost(host);
	const client = createClient(pluginHostProtocol);
	client.attach(core);
	const activate = () =>
		client.request("plugin.activate", {
			id: "flaky",
			main: new URL("./fixtures/second-time.ts", import.meta.url).pathname,
			commands: ["flaky.run"],
			providers: [],
		});

	await expect(activate()).rejects.toThrow("Not yet");
	await expect(activate()).resolves.toEqual({});
	await expect(
		client.request("command.run", { command: "flaky.run" }),
	).resolves.toEqual({});
});
