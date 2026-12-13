import { pathToFileURL } from "node:url";
import { createClient } from "@yaa/contracts/client";
import {
	type ConnectorCallResult,
	ConnectorError,
	type ConnectorReport,
	connectorAuthStatus,
} from "@yaa/contracts/connectors";
import { errorMessage } from "@yaa/contracts/errors";
import {
	type ExtractedFile,
	extractedFile,
	type KbPluginEvent,
	type SourcePage,
	sourcePage,
} from "@yaa/contracts/kb";
import { linkText } from "@yaa/contracts/links";
import { createLogger, errorData } from "@yaa/contracts/log";
import {
	pluginCoreProtocol,
	pluginHostChannels,
	pluginHostProtocol,
} from "@yaa/contracts/plugin-host-protocol";
import {
	type Port,
	type ProtocolDefinition,
	paramsSchema,
	type RequestName,
	resultSchema,
	safeParse,
} from "@yaa/contracts/protocol";
import {
	detection,
	discovery,
	quota,
	requestUsages,
} from "@yaa/contracts/providers";
import { createServer, type Handlers } from "@yaa/contracts/server";
import type {
	AgentProvider,
	CommandHandler,
	Connector,
	Disposable,
	KnowledgeExtractor,
	KnowledgeOcrEngine,
	KnowledgeSource,
	PluginContext,
	ProviderMachine,
	WorkflowStepRunner,
} from "@yaa/plugin-api";
import { backendModule } from "./backend-module.ts";
import { connectorStatusOf, toConnectorReport } from "./connector-status.ts";
import { createProgramsApi, programsOf } from "./programs.ts";
import { providerStatusOf } from "./provider-status.ts";
import { createUserFilesApi, userFilesOf } from "./user-files.ts";

type Service = (method: string, params: unknown) => Promise<unknown>;

type RegisteredConnector = {
	detect: Connector["detect"];
	authStatus: Connector["authStatus"];
	signIn: Connector["signIn"];
	signOut: Connector["signOut"];
	call: Service;
};

// A plugin's handlers behind its protocol: the params its caller sent are
// checked before a handler sees them.
const serviceOf = <P extends ProtocolDefinition>(
	owner: string,
	protocol: P,
	handlers: Handlers<P>,
): Service => {
	const isMethod = (method: string): method is RequestName<P> =>
		Object.hasOwn(protocol.requests, method);
	const run = async <M extends RequestName<P>>(method: M, params: unknown) => {
		const parsed = safeParse(paramsSchema(protocol, method), params);
		if (!parsed.success) throw parsed.error;
		return handlers[method](parsed.data);
	};
	return async (method, params) => {
		if (!isMethod(method)) {
			throw new Error(`${owner} serves no ${method}`);
		}
		return run(method, params);
	};
};

// Runs backend plugin code for the core: imports a plugin's module on its
// activation, calls the command handlers it registers and what it serves its
// UI, and gives it the plugin API, which the core answers. Plugin state
// lives in this process only, so the core can restart it after a crash.
const track = (
	registered: Set<Disposable>,
	disposable: Disposable,
): Disposable => {
	registered.add(disposable);
	return disposable;
};

export const startPluginHost = (port: Port) => {
	const { host: hostPort, core: corePort } = pluginHostChannels(port);
	const coreClient = createClient(pluginCoreProtocol);
	const active = new Set<string>();
	const handlers = new Map<string, CommandHandler>();
	const services = new Map<string, Service>();
	const providers = new Map<string, AgentProvider>();
	const connectors = new Map<string, RegisteredConnector>();
	const extractors = new Map<string, KnowledgeExtractor>();
	const ocrEngines = new Map<string, KnowledgeOcrEngine>();
	const kbSources = new Map<string, KnowledgeSource>();
	const workflowSteps = new Map<string, WorkflowStepRunner>();
	// The workflow steps under way, by call, to cancel them.
	const stepCalls = new Map<string, AbortController>();
	// By plugin: what hears the knowledge base's events.
	const kbListeners = new Map<string, Set<(event: KbPluginEvent) => void>>();
	const registeredAs = <T>(kind: string, into: Map<string, T>, id: string) => {
		const found = into.get(id);
		if (found === undefined) {
			throw new Error(`No ${kind} is registered as ${id}`);
		}
		return found;
	};
	const provider = (id: string) => {
		const found = providers.get(id);
		if (found === undefined) {
			throw new Error(`No provider is registered as ${id}`);
		}
		return found;
	};
	const connector = (id: string) => {
		const found = connectors.get(id);
		if (found === undefined) {
			throw new Error(`No connector is registered as ${id}`);
		}
		return found;
	};
	const detectVersion = async (entry: RegisteredConnector) => {
		const found = detection.parse(await entry.detect());
		return found.installed ? found.version : undefined;
	};
	const programs = createProgramsApi();
	const userFiles = createUserFilesApi();
	// Where a provider's agent runs: this machine, or an SSH host, whose
	// programs and files core reaches.
	const machineOf = (host: string | undefined): ProviderMachine =>
		host === undefined
			? { programs, userFiles }
			: {
					programs: programsOf({
						async find(name) {
							const found = await coreClient.request("host.find", {
								host,
								name,
							});
							return found.path ?? undefined;
						},
						run: (path, args, options) =>
							coreClient.request("host.run", {
								host,
								path,
								args,
								...(options?.cwd === undefined ? {} : { cwd: options.cwd }),
								...(options?.env === undefined ? {} : { env: options.env }),
								...(options?.input === undefined
									? {}
									: { input: options.input }),
								...(options?.timeoutMs === undefined
									? {}
									: { timeoutMs: options.timeoutMs }),
							}),
					}),
					userFiles: userFilesOf({
						async bytes(path) {
							const { base64 } = await coreClient.request("host.read", {
								host,
								path,
							});
							return base64 === null
								? undefined
								: Buffer.from(base64, "base64");
						},
						async entries(path) {
							const found = await coreClient.request("host.readDir", {
								host,
								path,
							});
							return found.entries;
						},
					}),
				};

	const server = createServer(
		pluginHostProtocol,
		{
			"plugin.activate": async ({ id, main, ...declared }) => {
				if (active.has(id)) throw new Error(`Plugin ${id} is already active`);
				// Marked first: a plugin whose activate throws stays failed until
				// the host restarts, rather than registering twice on a retry.
				active.add(id);
				// What this activation registers, undone when it fails, so the
				// next one starts clean.
				const registered = new Set<Disposable>();
				try {
					const module = backendModule.parse(
						await import(pathToFileURL(main).href),
					);
					await module.activate(context(id, declared, registered));
				} catch (error) {
					active.delete(id);
					for (const registration of registered) registration.dispose();
					throw error;
				}
				return {};
			},
			"command.run": async ({ command }) => {
				const handler = handlers.get(command);
				if (handler === undefined) {
					throw new Error(`No handler is registered for ${command}`);
				}
				await handler();
				return {};
			},
			"provider.status": ({ provider: id, host }) =>
				providerStatusOf(provider(id), machineOf(host)),
			"provider.spawn": async ({ provider: id, cwd, off, host }) =>
				provider(id).spawn({ cwd, off, machine: machineOf(host) }),
			"provider.discover": async ({ provider: id, cwd, repository, host }) => {
				const { discover } = provider(id);
				if (discover === undefined) {
					throw new Error(`Provider ${id} lists no MCP servers or skills`);
				}
				return discovery.parse(
					await discover({ cwd, repository, machine: machineOf(host) }),
				);
			},
			"provider.usageLog": async ({
				provider: id,
				session,
				after,
				until,
				host,
			}) => {
				const { usageLog } = provider(id);
				if (usageLog === undefined) {
					throw new Error(`Provider ${id} reads no usage of its sessions`);
				}
				return requestUsages.parse(
					await usageLog({ session, after, until, machine: machineOf(host) }),
				);
			},
			"provider.quota": async ({ provider: id, host }) => {
				const read = provider(id).quota;
				if (read === undefined) {
					throw new Error(`Provider ${id} reads no subscription limits`);
				}
				return quota.nullable().parse(await read({ machine: machineOf(host) }));
			},
			"connector.status": ({ connector: id }) =>
				connectorStatusOf(connector(id)),
			"connector.signIn": async ({
				connector: id,
				values,
			}): Promise<ConnectorReport> => {
				const entry = connector(id);
				if (entry.signIn === undefined) {
					throw new Error(`Connector ${id} does not support form sign-in`);
				}
				const auth = connectorAuthStatus.parse(await entry.signIn(values));
				return toConnectorReport(auth, await detectVersion(entry));
			},
			"connector.signOut": async ({
				connector: id,
			}): Promise<ConnectorReport> => {
				const entry = connector(id);
				if (entry.signOut === undefined) {
					throw new Error(`Connector ${id} does not support sign-out`);
				}
				const auth = connectorAuthStatus.parse(await entry.signOut());
				return toConnectorReport(auth, await detectVersion(entry));
			},
			"connector.call": async ({
				connector: id,
				method,
				params,
			}): Promise<ConnectorCallResult> => {
				try {
					const result = await connector(id).call(method, params);
					return { ok: true, result };
				} catch (error) {
					if (error instanceof ConnectorError) {
						return {
							ok: false,
							kind: error.kind,
							message: error.message,
							...(error.retryAfterMs === undefined
								? {}
								: { retryAfterMs: error.retryAfterMs }),
						};
					}
					return {
						ok: false,
						kind: "error",
						message: errorMessage(error),
					};
				}
			},
			"kb.extract": async ({
				extractor,
				name,
				base64,
			}): Promise<ExtractedFile> =>
				extractedFile.parse(
					await registeredAs("extractor", extractors, extractor).extract({
						name,
						bytes: Buffer.from(base64, "base64"),
					}),
				),
			"kb.ocr": async ({ engine, png }) => ({
				markdown: await registeredAs("OCR engine", ocrEngines, engine).read(
					Buffer.from(png, "base64"),
				),
			}),
			"kb.source.fetch": async ({ source, cursor }): Promise<SourcePage> =>
				sourcePage.parse(
					await registeredAs("source", kbSources, source).fetch(cursor),
				),
			"kb.event": ({ plugin, event }) => {
				for (const listener of kbListeners.get(plugin) ?? []) {
					try {
						listener(event);
					} catch (error) {
						log.error(
							`plugin ${plugin} failed on a knowledge base event`,
							errorData(error),
						);
					}
				}
				return {};
			},
			"workflow.step.run": async ({ step, call, ...given }) => {
				const runner = registeredAs("workflow step", workflowSteps, step);
				const abort = new AbortController();
				stepCalls.set(call, abort);
				try {
					const output = await runner.run({
						...given,
						signal: abort.signal,
						log: (text) => {
							coreClient
								.request("workflow.step.log", { call, text })
								.catch((error: unknown) =>
									log.warn(
										"a workflow step log line was lost",
										errorData(error),
									),
								);
						},
					});
					return { output };
				} finally {
					stepCalls.delete(call);
				}
			},
			"workflow.step.cancel": ({ call }) => {
				stepCalls.get(call)?.abort();
				return {};
			},
			"plugin.call": async ({ id, method, params }) => {
				const service = services.get(id);
				if (service === undefined) {
					throw new Error(`Plugin ${id} serves nothing`);
				}
				return { result: await service(method, params) };
			},
		},
		{
			onError: (error) => log.error("plugin request failed", errorData(error)),
		},
	);
	const log = createLogger(
		(record) => server.emit("log", record),
		"plugin-host",
	);

	// Registers what a plugin's manifest declares, once.
	const registrar =
		<T>(
			plugin: string,
			declared: readonly string[],
			into: Map<string, T>,
			registered: Set<Disposable>,
		) =>
		(name: string, value: T): Disposable => {
			if (!declared.includes(name)) {
				throw new Error(
					`Plugin ${plugin} registered ${name}, which its manifest does not contribute`,
				);
			}
			if (into.has(name)) throw new Error(`${name} is registered twice`);
			into.set(name, value);
			return track(registered, {
				dispose() {
					if (into.get(name) === value) into.delete(name);
				},
			});
		};

	const context = (
		id: string,
		declared: {
			commands: string[];
			providers: string[];
			connectors: string[];
			kbExtractors: string[];
			kbOcrEngines: string[];
			kbSources: string[];
			workflowSteps: string[];
		},
		registered: Set<Disposable>,
	): PluginContext => {
		const registerConnector = registrar(
			id,
			declared.connectors,
			connectors,
			registered,
		);
		return {
			id,
			commands: {
				register: registrar(id, declared.commands, handlers, registered),
			},
			providers: {
				register: registrar(id, declared.providers, providers, registered),
			},
			connectors: {
				register(name, implementation) {
					const { detect, authStatus, signIn, signOut } = implementation;
					return registerConnector(name, {
						detect: () => detect(),
						authStatus: () => authStatus(),
						signIn: signIn && ((values) => signIn(values)),
						signOut: signOut && (() => signOut()),
						call: serviceOf(
							`Connector ${name}`,
							implementation.protocol,
							implementation.handlers,
						),
					});
				},
				async call(targetConnector, protocol, method, params) {
					const reply = await coreClient.request("connector.call", {
						connector: targetConnector,
						method: String(method),
						params,
					});
					if (!reply.ok) {
						throw new ConnectorError(
							reply.kind,
							reply.message,
							reply.retryAfterMs,
						);
					}
					const parsed = safeParse(
						resultSchema(protocol, method),
						reply.result,
					);
					if (!parsed.success) throw parsed.error;
					return parsed.data;
				},
			},
			kb: {
				spaces: async () =>
					(await coreClient.request("kb.spaces", { plugin: id })).spaces,
				search: (query) =>
					coreClient.request("kb.search", { plugin: id, query }),
				get: (document) =>
					coreClient.request("kb.document", { plugin: id, id: document }),
				async ingest(space, item) {
					const { document } = await coreClient.request("kb.ingest", {
						plugin: id,
						space,
						item:
							item.type === "markdown"
								? item
								: {
										type: "file",
										name: item.name,
										base64: Buffer.from(item.bytes).toString("base64"),
									},
					});
					return document;
				},
				remember: async (input) =>
					(await coreClient.request("kb.remember", { plugin: id, fact: input }))
						.fact,
				async forget(what) {
					await coreClient.request("kb.forget", { plugin: id, what });
				},
				requestAccess: (request) =>
					coreClient.request("kb.requestAccess", { plugin: id, ...request }),
				watch(listener) {
					const listeners = kbListeners.get(id) ?? new Set();
					kbListeners.set(id, listeners);
					listeners.add(listener);
					if (listeners.size === 1) {
						coreClient
							.request("kb.watch", { plugin: id, watching: true })
							.catch((error: unknown) =>
								log.error(
									"watching the knowledge base failed",
									errorData(error),
								),
							);
					}
					return track(registered, {
						dispose() {
							listeners.delete(listener);
							if (listeners.size > 0) return;
							kbListeners.delete(id);
							coreClient
								.request("kb.watch", { plugin: id, watching: false })
								.catch((error: unknown) =>
									log.error(
										"no longer watching the knowledge base failed",
										errorData(error),
									),
								);
						},
					});
				},
				registerExtractor: registrar(
					id,
					declared.kbExtractors,
					extractors,
					registered,
				),
				registerOcrEngine: registrar(
					id,
					declared.kbOcrEngines,
					ocrEngines,
					registered,
				),
				registerSource: registrar(
					id,
					declared.kbSources,
					kbSources,
					registered,
				),
			},
			workflows: {
				registerStep: registrar(
					id,
					declared.workflowSteps,
					workflowSteps,
					registered,
				),
				async publish(name, event) {
					await coreClient.request("events.publish", {
						plugin: id,
						name,
						project: event.project ?? null,
						data: event.data ?? {},
					});
				},
			},
			secrets: {
				status: () => coreClient.request("secrets.status", {}),
				async get(key) {
					const { value } = await coreClient.request("secrets.get", {
						plugin: id,
						key,
					});
					return value ?? undefined;
				},
				async set(key, value) {
					await coreClient.request("secrets.set", {
						plugin: id,
						key,
						value,
					});
				},
				async delete(key) {
					await coreClient.request("secrets.delete", { plugin: id, key });
				},
			},
			notifications: {
				async post({ link, ...notification }) {
					await coreClient.request("notifications.post", {
						plugin: id,
						...notification,
						...(link === undefined ? {} : { link: linkText(link) }),
					});
				},
			},
			storage: {
				async get(key) {
					const { value } = await coreClient.request("storage.get", {
						plugin: id,
						key,
					});
					return value === null ? undefined : JSON.parse(value);
				},
				async set(key, value) {
					await coreClient.request("storage.set", {
						plugin: id,
						key,
						value: value === undefined ? null : JSON.stringify(value),
					});
				},
			},
			programs,
			userFiles,
			serve(protocol, served) {
				if (services.has(id)) throw new Error(`Plugin ${id} serves twice`);
				const service = serviceOf(`Plugin ${id}`, protocol, served);
				services.set(id, service);
				const serving = track(registered, {
					dispose() {
						if (services.get(id) === service) services.delete(id);
					},
				});
				return {
					emit(event, payload) {
						server.emit("plugin.event", { plugin: id, event, payload });
					},
					dispose: serving.dispose,
				};
			},
			log: createLogger(
				(record) =>
					server.emit("log", {
						...record,
						data: { plugin: id, ...record.data },
					}),
				"plugin-host",
			),
		};
	};

	// Plugin code that throws outside a request leaves the host in an unknown
	// state: logged, then fatal, and the core starts a new host.
	process.on("uncaughtException", (error) => {
		log.error("uncaught exception in the plugin host", errorData(error));
		console.error(error);
		setImmediate(() => process.exit(1));
	});

	coreClient.attach(corePort);
	server.connect(hostPort);
};
