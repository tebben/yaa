// The hello plugin's backend: the example of a plugin with a command, a
// key and a panel, and of one that feeds the knowledge base: a space of its
// own, an extractor for CSV files, a source, and an ask for Work.
import type { PluginBackend } from "@yaa/plugin-api";
import { csvTable } from "./lib/csv.ts";
import { tipsPage } from "./lib/tips.ts";

export const activate: PluginBackend["activate"] = ({ commands, kb, log }) => {
	commands.register("hello.greet", () => {
		log.info("Hello from the hello plugin");
	});
	kb.registerExtractor("hello.csv", {
		extract: async ({ bytes }) => csvTable(new TextDecoder().decode(bytes)),
	});
	kb.registerSource("hello.tips", { fetch: async () => tipsPage() });
	kb.watch((event) => {
		if (event.type === "kb.document.ingested") {
			log.info(`Ingested ${event.title} in ${event.space}`);
		}
		if (event.type === "kb.access") {
			log.info(`Access to ${event.space}: ${event.granted ? "yes" : "no"}`);
		}
	});
	// Asked once: the ask waits in the Knowledge section's inbox, and a
	// refusal stands.
	kb.requestAccess({
		spaces: ["work"],
		rights: "read",
		reason: "To show how a plugin asks for a space it does not own.",
	}).catch((error: unknown) =>
		log.error("Could not ask for Work", { error: String(error) }),
	);
};
