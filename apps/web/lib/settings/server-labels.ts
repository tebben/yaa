import type { ModelServer, ServerReport } from "@yaa/contracts/model-servers";
import { checkingLook, type StateLook, stateLooks } from "../doctor/index.ts";

// A model server's state as its row shows it.
export const serverLook = (report: ServerReport | undefined): StateLook =>
	report === undefined
		? checkingLook
		: report.state === "online"
			? { ...stateLooks.ok, label: "Online" }
			: report.signIn
				? { ...stateLooks["signed-out"], label: "Needs a key" }
				: { ...stateLooks.failed, label: "Offline" };

// What a model server's row says after its name: its address, where it
// runs and how many models it lists.
export const serverFacts = (
	server: ModelServer,
	report: ServerReport | undefined,
): string[] => [
	server.url.replace(/^https?:\/\//, ""),
	...(server.local
		? ["this computer"]
		: server.private
			? ["private spaces"]
			: []),
	...(report?.state === "online"
		? [
				report.models.length === 1
					? "1 model"
					: `${report.models.length} models`,
			]
		: []),
];
