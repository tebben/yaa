import { join } from "node:path";
import type { Client } from "@yaa/contracts/client";
import {
	botSpace,
	extractedFile,
	type KbChange,
	type KbContributions,
	type KbModelServer,
	type KbRights,
	pluginSpaceId,
	type SourceFilter,
	type SourcePage,
	type SourceTarget,
} from "@yaa/contracts/kb";
import {
	type KbProtocol,
	kbChannels,
	kbCoreProtocol,
	kbProtocol,
	type spaceSpec,
} from "@yaa/contracts/kb-protocol";
import { errorData, type Logger, type LogRecord } from "@yaa/contracts/log";
import type { PluginManifest } from "@yaa/contracts/plugin-manifest";
import type { Project } from "@yaa/contracts/projects";
import type { Port } from "@yaa/contracts/protocol";
import { createServer } from "@yaa/contracts/server";
import type { ModelChoice } from "@yaa/contracts/settings";
import type * as z from "zod";
import { createChildSupervisor } from "../child-supervisor.ts";
import type { KbSources } from "./kb-sources.ts";

type SpaceSpec = z.infer<typeof spaceSpec>;

const PROJECT_SPACE = "project:";

export const projectSpace = (project: string) => `${PROJECT_SPACE}${project}`;

// The project whose space it is; null for any other space.
export const spaceProject = (space: string): string | null =>
	space.startsWith(PROJECT_SPACE) ? space.slice(PROJECT_SPACE.length) : null;

// The spaces yaa keeps: one per project, those plugins declare, and one
// per bot (docs/spec/16-knowledge-base.md, Spaces and grants). The user's
// own, such as Personal and Work, the KB keeps itself.
export const spacesFor = (
	projects: readonly Project[],
	plugins: readonly PluginManifest[],
	bots: readonly { id: string; name: string }[] = [],
): SpaceSpec[] => [
	...projects.map(
		(project): SpaceSpec => ({
			id: projectSpace(project.id),
			kind: "project",
			name: project.name,
			privacy: "agents",
		}),
	),
	...plugins.flatMap((plugin) =>
		plugin.contributes.kbSpaces.map(
			(space): SpaceSpec => ({
				id: pluginSpaceId(plugin.id, space.name),
				kind: "plugin",
				name: space.title,
				privacy: space.privacy,
			}),
		),
	),
	...bots.map(
		(bot): SpaceSpec => ({
			id: botSpace(bot.id),
			kind: "bot",
			name: bot.name,
			privacy: "agents",
		}),
	),
];

// What plugins contribute to the knowledge base: extractors, OCR engines
// and sources.
export const contributionsOf = (
	plugins: readonly PluginManifest[],
): KbContributions => ({
	extractors: plugins.flatMap(({ contributes }) =>
		contributes.kbExtractors.map(({ id, title, extensions }) => ({
			id,
			title,
			extensions,
		})),
	),
	ocrEngines: plugins.flatMap(({ contributes }) =>
		contributes.kbOcrEngines.map(({ id, title, local }) => ({
			id,
			title,
			local,
		})),
	),
	sources: plugins.flatMap(({ contributes }) =>
		contributes.kbSources.map(({ id, title }) => ({ id, title })),
	),
});

export type KnowledgeOptions = {
	dataDir: string;
	vecExtension: string;
	request(id: number): void;
	stop(): void;
	write(record: LogRecord): void;
	log: Logger;
	projects(): readonly Project[];
	plugins(): readonly PluginManifest[];
	// The bots, whose scratch spaces the KB keeps.
	bots(): readonly { id: string; name: string }[];
	// A one-shot on an agent's or a model server's model, with PNGs in
	// base64.
	complete(
		model: ModelChoice,
		prompt: string,
		images: readonly string[],
	): Promise<string>;
	// The model servers, as the KB needs them.
	servers(): KbModelServer[];
	// Plugins' extractors and OCR engines, with bytes in base64.
	extract(extractor: string, name: string, base64: string): Promise<unknown>;
	ocr(engine: string, png: string): Promise<{ markdown: string }>;
	// The items of a source that is not a folder that the filter keeps.
	fetch(
		target: SourceTarget,
		cursor: string | null,
		filter: SourceFilter,
	): Promise<SourcePage>;
	// A drive folder's files, through its files connector.
	files: Pick<KbSources["files"], "list" | "read" | "settle">;
	onChange(change: KbChange): void;
	onIngested(event: {
		document: number;
		space: string;
		title: string;
		source: number | null;
	}): void;
	onSynced(event: { source: number; space: string; queued: number }): void;
	onAccessAnswered(event: {
		plugin: string;
		space: string;
		rights: KbRights;
		granted: boolean;
	}): void;
};

export type Knowledge = {
	client(): Client<KbProtocol>;
	attach(port: Port, id: number): void;
	// The projects changed: their spaces follow.
	// The projects or bots changed: the spaces they own.
	spacesChanged(): void;
	// The plugins changed: their spaces follow, and the KB uses what they
	// contribute now.
	pluginsChanged(): void;
	// The model servers changed.
	serversChanged(): void;
	// What a reader may read: its own spaces and those granted to its
	// principal, never a local-only one.
	readable(principal: string, own: readonly string[]): Promise<string[]>;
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
	plugins,
	bots,
	complete,
	servers,
	extract,
	ocr,
	fetch,
	files,
	onChange,
	onIngested,
	onSynced,
	onAccessAnswered,
}: KnowledgeOptions): Knowledge => {
	const allowsAgents = async (space: string) => {
		const { spaces } = await supervisor.client().request("kb.spaces", {});
		return spaces.find(({ id }) => id === space)?.privacy === "agents";
	};
	// The KB's own requests: the agent, and an OCR engine that runs outside
	// this machine, read only spaces that allow agents.
	const coreServer = createServer(
		kbCoreProtocol,
		{
			// An agent reads only spaces that allow agents; a model server
			// also local-only ones where it may read private spaces.
			"kb.model.complete": async ({ space, model, prompt, images }) => {
				const mayRead =
					"server" in model &&
					servers().some(
						({ id, private: reads }) => id === model.server && reads,
					);
				if (!mayRead && !(await allowsAgents(space))) {
					throw new Error(`The space ${space} is local only`);
				}
				return { text: await complete(model, prompt, images) };
			},
			"kb.plugin.extract": async ({ extractor, name, base64 }) =>
				extractedFile.parse(await extract(extractor, name, base64)),
			"kb.plugin.ocr": async ({ engine, space, png }) => {
				const found = contributionsOf(plugins()).ocrEngines.find(
					({ id }) => id === engine,
				);
				if (found === undefined) {
					throw new Error(`No plugin contributes the OCR engine ${engine}`);
				}
				if (!found.local && !(await allowsAgents(space))) {
					throw new Error(
						`The space ${space} is local only, and ${found.title} runs outside this machine`,
					);
				}
				return ocr(engine, png);
			},
			"kb.source.fetch": ({ target, cursor, filter }) =>
				fetch(target, cursor, filter),
			"kb.files.list": ({ ref, subfolders }) => files.list(ref, subfolders),
			"kb.files.read": ({ ref, path }) => files.read(ref, path),
			"kb.files.settle": (params) => files.settle(params),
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
			client.subscribe("kb.document.ingested", onIngested);
			client.subscribe("kb.source.synced", onSynced);
			client.subscribe("kb.access.answered", onAccessAnswered);
			client
				.request("kb.open", {
					dir: join(dataDir, "kb"),
					vecExtension,
					spaces: spacesFor(projects(), plugins(), bots()),
					contributions: contributionsOf(plugins()),
					servers: servers(),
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
	const ensureSpaces = () => {
		if (!supervisor.isRunning()) return;
		supervisor
			.client()
			.request("kb.spaces.ensure", {
				spaces: spacesFor(projects(), plugins(), bots()),
			})
			.catch((error: unknown) =>
				log.error("updating the knowledge spaces failed", errorData(error)),
			);
	};
	return {
		client: supervisor.client,
		attach: supervisor.attach,
		spacesChanged: ensureSpaces,
		pluginsChanged() {
			ensureSpaces();
			if (!supervisor.isRunning()) return;
			supervisor
				.client()
				.request("kb.contributions.set", contributionsOf(plugins()))
				.catch((error: unknown) =>
					log.error(
						"updating what plugins contribute to the knowledge base failed",
						errorData(error),
					),
				);
		},
		serversChanged() {
			if (!supervisor.isRunning()) return;
			supervisor
				.client()
				.request("kb.servers.set", { servers: servers() })
				.catch((error: unknown) =>
					log.error(
						"updating the knowledge base's model servers failed",
						errorData(error),
					),
				);
		},
		async readable(principal, own) {
			const client = supervisor.client();
			const [{ spaces }, { grants }] = await Promise.all([
				client.request("kb.spaces", {}),
				client.request("kb.granted", { principal }),
			]);
			const allowed = new Set([...own, ...grants.map(({ space }) => space)]);
			return spaces
				.filter((space) => space.privacy === "agents" && allowed.has(space.id))
				.map((space) => space.id);
		},
	};
};
