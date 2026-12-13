import { join } from "node:path";
import type { Project } from "@yaa/contracts/projects";
import { spacesFor } from "@yaa/core/kb";
import { createModels, openKnowledgeBase } from "@yaa/kb";
import { getLoadablePath } from "sqlite-vec";

const here = join(import.meta.dirname, "knowledge");

// The demo's knowledge base: Work documents and facts, the first project's
// docs folder as a watched source, Work granted to that project, and a fact
// an agent proposed waiting in the inbox (docs/spec/16-knowledge-base.md).
export const seedKnowledge = async (
	dataDir: string,
	projects: readonly Project[],
) => {
	const [first] = projects;
	if (first === undefined) return;
	const dir = join(dataDir, "kb");
	const kb = openKnowledgeBase({
		dir,
		vecExtension: getLoadablePath(),
		models: createModels({
			dir: join(dir, "models"),
			onChange: () => undefined,
		}),
		// The demo's spaces start on local models; none asks the agent.
		agent: {
			complete: () => Promise.reject(new Error("No agent while seeding")),
		},
		spaces: spacesFor(projects),
		onChange: () => undefined,
		onError: (message, error) => {
			throw new Error(message, { cause: error });
		},
	});
	try {
		await kb.ingestFiles(
			"work",
			["platform-handbook.md", "change-freeze.html", "onboarding-nl.txt"].map(
				(name) => join(here, name),
			),
		);
		await kb.addSource(
			join(first.path, "docs"),
			`project:${first.id}`,
			"watch",
		);
		kb.grant(`project:${first.id}`, "work", true);
		kb.saveFact(undefined, {
			space: "work",
			title: "Production deploys go through the release pipeline",
			body: "Never deploy by hand. Tag `v*` on main; the pipeline needs **two approvals** for production.\n\nRollback: run the previous tag's job again.",
			appliesTo: { projects: [first.id], paths: [], keywords: ["deploy"] },
		});
		kb.saveFact(undefined, {
			space: "work",
			title: "Company cloud: EU regions only",
			body: "Customer data stays in eu-west-1 and eu-central-1.",
		});
		kb.proposeFact(
			{
				space: `project:${first.id}`,
				title: "The lexer knows three kinds of token",
				body: "Words, numbers and punctuation; anything else is an error.",
				appliesTo: { projects: [first.id], paths: [], keywords: [] },
			},
			`agent in ${first.name}/main`,
		);
		await kb.idle();
	} finally {
		kb.close();
	}
};
