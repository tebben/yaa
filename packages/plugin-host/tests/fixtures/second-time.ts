// A backend that registers its command and then fails, the first time.
import type { PluginBackend } from "@yaa/plugin-api";

let calls = 0;

export const activate: PluginBackend["activate"] = ({ commands }) => {
	commands.register("flaky.run", () => {});
	calls += 1;
	if (calls === 1) throw new Error("Not yet");
};
