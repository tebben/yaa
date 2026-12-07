import * as z from "zod";
import { type ToolPart, text } from "../agent-tools/yaa-tools.ts";
import type { Artifacts } from "./artifacts.ts";

const INSTRUCTIONS =
	"When you make a file for the user to look at rather than a change to the code, such as a report, an HTML page or mockup, an image or chart, a diagram, a slide deck or a PDF, publish it with artifact_publish: yaa shows it in the chat and opens it for the user, so do not tell them a path to open. Write such files outside the repository unless the user wants them in it, and publish again after each change. yaa shows a page offline: put its CSS, scripts and images inline or in the folder you publish, never on a CDN. Make a slide deck one HTML page, and a diagram a Mermaid (.mmd) file or an SVG.";

// The tools with which an agent shows the user what it made
// (docs/spec/05-agents-chat.md).
export const artifactTools = (artifacts: Artifacts): ToolPart => ({
	instructions: INSTRUCTIONS,
	register(server, { sessionId }) {
		if (sessionId === undefined) return;
		server.registerTool(
			"artifact_publish",
			{
				description:
					"Shows the user a file or folder you made, in the chat and in yaa's editor: a page, image, document, diagram, deck, PDF or video. yaa keeps a copy, so a later change needs another publish, which becomes the next version.",
				inputSchema: z.object({
					path: z
						.string()
						.describe(
							"Absolute path of the file, or of a folder for a page with files of its own",
						),
					title: z.string().min(1).describe("A short name for the user"),
					summary: z.string().optional().describe("One line on what it shows"),
					entry: z
						.string()
						.optional()
						.describe(
							"Of a folder, the file that opens, relative to it; index.html by default",
						),
					id: z
						.string()
						.optional()
						.describe(
							"The id of an artifact this is a new version of, when published from another path",
						),
				}),
			},
			async (input) => {
				const published = await artifacts.publish(sessionId, input);
				return text(
					`Published "${published.title}" as artifact ${published.id}, version ${published.version}. The user sees it in the chat; refer to it by its title, not by its path.`,
				);
			},
		);
		server.registerTool(
			"artifact_list",
			{
				description:
					"Lists the artifacts published in this chat, with their ids, latest versions and paths.",
				inputSchema: z.object({}),
				annotations: { readOnlyHint: true },
			},
			async () => {
				const found = artifacts.list(sessionId);
				return text(
					found.length === 0
						? "No artifacts yet."
						: found
								.map(
									({ id, version, title, source }) =>
										`- ${id} v${version}: ${title} (${source})`,
								)
								.join("\n"),
				);
			},
		);
	},
});
