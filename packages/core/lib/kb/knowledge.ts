import { join } from "node:path";
import type { Client } from "@yaa/contracts/client";
import type { KbChange } from "@yaa/contracts/kb";
import {
	type KbProtocol,
	kbChannels,
	kbCoreProtocol,
	kbProtocol,
	type spaceSpec,
} from "@yaa/contracts/kb-protocol";
import { errorData, type Logger, type LogRecord } from "@yaa/contracts/log";
import type { Project } from "@yaa/contracts/projects";
import type { Port } from "@yaa/contracts/protocol";
import { createServer } from "@yaa/contracts/server";
import type * as z from "zod";
import { createChildSupervisor } from "../child-supervisor.ts";

type SpaceSpec = z.infer<typeof spaceSpec>;

export const projectSpace = (project: string) => `project:${project}`;

// The spaces yaa keeps: Personal, local only; Work; one per project
// (docs/spec/16-knowledge-base.md, Spaces and grants).
export const spacesFor = (projects: readonly Project[]): SpaceSpec[] => [
	{ id: "personal", kind: "personal", name: "Personal", privacy: "local" },
	{ id: "work", kind: "work", name: "Work", privacy: "agents" },
	...projects.map((project) => ({
		id: projectSpace(project.id),
		kind: "project" as const,
		name: project.name,
		privacy: "agents" as const,
	})),
];

export type KnowledgeOptions = {
	dataDir: string;
	vecExtension: string;
	request(id: number): void;
	stop(): void;
	write(record: LogRecord): void;
	log: Logger;
	projects(): readonly Project[];
	// A one-shot on the agent's model for the knowledge base, with PNGs in
	// base64.
	agent(prompt: string, images: readonly string[]): Promise<string>;
	onChange(change: KbChange): void;
};

export type Knowledge = {
	client(): Client<KbProtocol>;
	attach(port: Port, id: number): void;
	// The projects changed: their spaces follow.
	projectsChanged(): void;
	// What a project's agents may read: its own space and those granted to
	// it, never a local-only one.
	readable(project: string): Promise<string[]>;
};

// The knowledge base's process under core (docs/spec/16-knowledge-base.md):
// it starts on first use, opens the KB in the data folder, and comes back
// after a crash on the next use.
export const createKnowledge = ({
	dataDir,
	vecExtension,
	request,
	stop,
	write,
	log,
	projects,
	agent,
	onChange,
}: KnowledgeOptions): Knowledge => {
	// The KB's own requests: the agent reads only spaces that allow agents.
	const coreServer = createServer(
		kbCoreProtocol,
		{
			"kb.agent.complete": async ({ space, prompt, images }) => {
				const { spaces } = await supervisor.client().request("kb.spaces", {});
				const found = spaces.find(({ id }) => id === space);
				if (found?.privacy !== "agents") {
					throw new Error(`The space ${space} does not allow agents`);
				}
				return { text: await agent(prompt, images) };
			},
		},
		{
			onError: (error) =>
				log.error("a knowledge base request failed", errorData(error)),
		},
	);
	const supervisor = createChildSupervisor({
		name: "knowledge base",
		protocol: kbProtocol,
		request,
		stop,
		setup: (client) => {
			client.subscribe("log", write);
			client.subscribe("kb.changed", onChange);
			client
				.request("kb.open", {
					dir: join(dataDir, "kb"),
					vecExtension,
					spaces: spacesFor(projects()),
				})
				.catch((error: unknown) =>
					log.error("opening the knowledge base failed", errorData(error)),
				);
		},
		connect: (port) => {
			const { kb, core } = kbChannels(port);
			coreServer.connect(core);
			return kb;
		},
		log,
		onLost: () => onChange({ what: "spaces" }),
	});
	return {
		client: supervisor.client,
		attach: supervisor.attach,
		projectsChanged() {
			if (!supervisor.isRunning()) return;
			supervisor
				.client()
				.request("kb.spaces.ensure", { spaces: spacesFor(projects()) })
				.catch((error: unknown) =>
					log.error("updating the knowledge spaces failed", errorData(error)),
				);
		},
		async readable(project) {
			const client = supervisor.client();
			const [{ spaces }, { spaces: granted }] = await Promise.all([
				client.request("kb.spaces", {}),
				client.request("kb.granted", { project }),
			]);
			const allowed = new Set([projectSpace(project), ...granted]);
			return spaces
				.filter((space) => space.privacy === "agents" && allowed.has(space.id))
				.map((space) => space.id);
		},
	};
};
