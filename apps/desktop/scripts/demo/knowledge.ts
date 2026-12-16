import { join } from "node:path";
import { sourceFilter } from "@yaa/contracts/kb";
import type { Project } from "@yaa/contracts/projects";
import { spacesFor } from "@yaa/core/kb";
import { createModels, openKnowledgeBase } from "@yaa/kb";
import { getLoadablePath } from "sqlite-vec";

const here = join(import.meta.dirname, "knowledge");

// The demo's knowledge base: Work documents of each kind the viewer shows
// (Markdown, a web page, text, a PDF, code and an image) with tags and
// facts, a space of the user's own for the company, the first project's
// docs folder as a watched source, Work granted to that project, and a
// fact an agent proposed waiting in the inbox
// (docs/spec/16-knowledge-base.md).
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
		// The demo's spaces start on local models; none asks another.
		model: {
			complete: () => Promise.reject(new Error("No models while seeding")),
		},
		plugins: {
			extract: () => Promise.reject(new Error("No plugins while seeding")),
			ocr: () => Promise.reject(new Error("No plugins while seeding")),
		},
		contributions: { extractors: [], ocrEngines: [], sources: [] },
		servers: [],
		fetch: () => Promise.reject(new Error("No connectors while seeding")),
		drive: {
			list: () => Promise.reject(new Error("No connectors while seeding")),
			read: () => Promise.reject(new Error("No connectors while seeding")),
			settle: () => Promise.reject(new Error("No connectors while seeding")),
		},
		// Plugins' spaces come once core opens the KB with their manifests.
		spaces: spacesFor(projects, []),
		onChange: () => undefined,
		onIngested: () => undefined,
		onSynced: () => undefined,
		onAccessAnswered: () => undefined,
		onError: (message, error) => {
			throw new Error(message, { cause: error });
		},
	});
	try {
		const [handbook, freeze, onboarding, guide] = await kb.ingestFiles(
			"work",
			[
				"platform-handbook.md",
				"change-freeze.html",
				"onboarding-nl.txt",
				"platform-handbook.pdf",
				"deploy.yaml",
				"whiteboard-deploy-pipeline.png",
			].map((name) => join(here, name)),
		);
		const tag = (id: number | undefined, name: string) => {
			if (id !== undefined) kb.tagDocuments({ ids: [id] }, name, true);
		};
		tag(handbook, "Handbook");
		tag(handbook, "Deploys");
		tag(freeze, "Deploys");
		tag(onboarding, "Onboarding");
		tag(guide, "Deploys");
		const company = kb.createSpace({
			name: "Company",
			icon: "building-2",
			privacy: "agents",
		});
		kb.ingestText(
			company.id,
			"Travel and expenses",
			"Book trains for trips under 700 km. Expenses go in within 30 days, with the receipt.",
		);
		await kb.addSource(
			{ kind: "folder", ref: join(first.path, "docs") },
			"docs",
			`project:${first.id}`,
			"watch",
			sourceFilter.parse({}),
		);
		kb.grant(`project:${first.id}`, "work", "propose");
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
		kb.addFact(
			{
				space: `project:${first.id}`,
				title: "The lexer knows three kinds of token",
				body: "Words, numbers and punctuation; anything else is an error.",
				appliesTo: { projects: [first.id], paths: [], keywords: [] },
			},
			`agent in ${first.name}/main`,
			"proposed",
		);
		await kb.idle();
	} finally {
		kb.close();
	}
};
