import { type CacheSnapshot, ConnectorError } from "@yaa/contracts/connectors";
import { errorMessage } from "@yaa/contracts/errors";
import { issueTrackerProtocol } from "@yaa/contracts/issue-tracker";
import type { PluginConnector } from "@yaa/contracts/plugin-manifest";
import {
	type Disposable,
	type ProtocolDefinition,
	ProtocolError,
	paramsSchema,
	type RequestName,
	type ResultOut,
	resultSchema,
	safeParse,
} from "@yaa/contracts/protocol";
import {
	REQUESTS_RESOURCE,
	sourceControlProtocol,
} from "@yaa/contracts/source-control";
import type { TypedCacheSnapshot, ViewConnectors } from "@yaa/plugin-api/ui";
import type { CoreConnection } from "../core-connection.ts";

export type ConnectorAccessOptions = {
	core: CoreConnection;
	track(disposable: Disposable): Disposable;
};

export type ViewConnectorsOptions = ConnectorAccessOptions & {
	connectors: () => Promise<readonly PluginConnector[]>;
};

const toTypedSnapshot = <
	P extends ProtocolDefinition,
	M extends RequestName<P>,
>(
	protocol: P,
	method: M,
	snapshot: CacheSnapshot,
): TypedCacheSnapshot<ResultOut<P, M>> => {
	const base = {
		status: snapshot.status,
		...(snapshot.updatedAt === undefined
			? {}
			: { updatedAt: snapshot.updatedAt }),
		...(snapshot.error === undefined ? {} : { error: snapshot.error }),
		...(snapshot.errorKind === undefined
			? {}
			: { errorKind: snapshot.errorKind }),
		...(snapshot.rateLimitedUntil === undefined
			? {}
			: { rateLimitedUntil: snapshot.rateLimitedUntil }),
	};
	if (snapshot.data === undefined) return base;
	const parsed = safeParse(resultSchema(protocol, method), snapshot.data);
	if (!parsed.success) {
		return {
			status: "error",
			error: parsed.error.message,
			errorKind: "error",
			...(snapshot.updatedAt === undefined
				? {}
				: { updatedAt: snapshot.updatedAt }),
		};
	}
	return { ...base, data: parsed.data };
};

// What a connector client does besides listing the connectors, bound to
// `track` so every watch and listener tears down with its owner. The app's own
// watches, such as the left menu's, use it as views do.
export const createConnectorAccess = ({
	core,
	track,
}: ConnectorAccessOptions): Omit<ViewConnectors, "list"> => {
	const { client, onRestart } = core;

	const access: Omit<ViewConnectors, "list" | "watchRequests"> = {
		status: (connector) => client.request("connectors.inspect", { connector }),
		projectConfig: (project) =>
			client.request("connectors.projectConfig", { project }),
		async sourceControlFor(project) {
			const { match } = await client.request(
				"connectors.resolveSourceControl",
				{
					project,
				},
			);
			return match ?? undefined;
		},
		async issueTrackerFor(project) {
			const { match } = await client.request("connectors.resolveIssueTracker", {
				project,
			});
			return match ?? undefined;
		},
		watchIssueTracker(project, listener) {
			let stopped = false;
			const read = () =>
				access.issueTrackerFor(project).then(
					(match) => {
						if (!stopped) listener(match);
					},
					() => {
						if (!stopped) listener(undefined);
					},
				);
			void read();
			const changes = client.subscribe(
				"connectors.projectConfigChanged",
				(event) => {
					if (event.project === project) void read();
				},
			);
			return track({
				dispose() {
					stopped = true;
					changes.dispose();
				},
			});
		},
		async issue(project, key) {
			const match = await access.issueTrackerFor(project);
			if (match === undefined)
				throw new Error("The project has no issue tracker");
			const { issue } = await access
				.client(match.connector, issueTrackerProtocol)
				.request("issues.get", { repo: match.repo, key });
			return issue;
		},
		client: (connector, protocol) => ({
			async request(method, params) {
				const parsedParams = safeParse(paramsSchema(protocol, method), params);
				if (!parsedParams.success) {
					throw new ProtocolError(
						"invalid_params",
						`Invalid params for ${method}: ${parsedParams.error.message}`,
					);
				}
				const reply = await client.request("connectors.call", {
					connector,
					method,
					params: parsedParams.data,
				});
				if (!reply.ok) {
					throw new ConnectorError(
						reply.kind,
						reply.message,
						reply.retryAfterMs,
					);
				}
				const parsed = safeParse(resultSchema(protocol, method), reply.result);
				if (parsed.success) return parsed.data;
				throw new ProtocolError(
					"invalid_result",
					`Invalid result for ${method}: ${parsed.error.message}`,
				);
			},
		}),
		watch(spec, listener) {
			const parsedParams = safeParse(
				paramsSchema(spec.protocol, spec.method),
				spec.params,
			);
			if (!parsedParams.success) {
				throw new ProtocolError(
					"invalid_params",
					`Invalid params for ${spec.method}: ${parsedParams.error.message}`,
				);
			}
			const priority = spec.priority ?? "active";
			let disposed = false;
			let subscriptionId: string | undefined;
			let token = 0;
			let receivedLiveEvent = false;

			const emit = (snapshot: CacheSnapshot) => {
				if (disposed) return;
				listener(toTypedSnapshot(spec.protocol, spec.method, snapshot));
			};

			const unsubscribeEvent = client.subscribe(
				"connectors.cacheChanged",
				(event) => {
					if (
						event.connector !== spec.connector ||
						event.repository !== spec.repository ||
						event.resource !== spec.resource
					) {
						return;
					}
					receivedLiveEvent = true;
					emit(event.snapshot);
				},
			);

			const subscribeWatch = () => {
				const currentToken = ++token;
				receivedLiveEvent = false;
				void client
					.request("connectors.watch", {
						connector: spec.connector,
						repository: spec.repository,
						resource: spec.resource,
						method: spec.method,
						params: parsedParams.data,
						priority,
					})
					.then(
						(reply) => {
							if (disposed || currentToken !== token) {
								void client
									.request("connectors.unwatch", {
										subscriptionId: reply.subscriptionId,
									})
									.catch(() => undefined);
								return;
							}
							subscriptionId = reply.subscriptionId;
							if (!receivedLiveEvent) emit(reply.snapshot);
						},
						(reason: unknown) => {
							if (disposed || currentToken !== token) return;
							emit({
								status: "error",
								error: errorMessage(reason),
								errorKind: "error",
							});
						},
					);
			};

			subscribeWatch();
			const unsubscribeRestart = onRestart(subscribeWatch);

			const stop = track({
				dispose() {
					if (disposed) return;
					disposed = true;
					token += 1;
					unsubscribeEvent.dispose();
					unsubscribeRestart.dispose();
					if (subscriptionId !== undefined) {
						const id = subscriptionId;
						subscriptionId = undefined;
						void client
							.request("connectors.unwatch", { subscriptionId: id })
							.catch(() => undefined);
					}
				},
			});

			return {
				dispose: stop.dispose,
				async refresh() {
					if (disposed) return;
					const { snapshot } = await client.request("connectors.refresh", {
						connector: spec.connector,
						repository: spec.repository,
						resource: spec.resource,
						method: spec.method,
						params: parsedParams.data,
					});
					emit(snapshot);
				},
			};
		},
		async invalidate(connector, repository, resource) {
			await client.request("connectors.invalidate", {
				connector,
				...(repository === undefined ? {} : { repository }),
				...(resource === undefined ? {} : { resource }),
			});
		},
	};

	return {
		...access,
		watchRequests(project, listener, priority = "active") {
			let inner: (Disposable & { refresh(): Promise<void> }) | undefined;
			let stopped = false;
			// Counts the resolves, so only the latest one's answer counts.
			let resolves = 0;
			// Finds the project's source control again, as when its connector
			// is chosen, and watches its requests there.
			const resolve = () => {
				const asked = ++resolves;
				access.sourceControlFor(project).then(
					(match) => {
						if (stopped || asked !== resolves) return;
						inner?.dispose();
						inner = undefined;
						if (match === undefined) {
							listener({ match, snapshot: { status: "idle" } });
							return;
						}
						inner = access.watch(
							{
								connector: match.connector,
								repository: match.repo.fullPath,
								resource: REQUESTS_RESOURCE,
								protocol: sourceControlProtocol,
								method: "sc.listRequests",
								params: { repo: match.repo, state: "all" },
								priority,
							},
							(snapshot) => listener({ match, snapshot }),
						);
					},
					(reason: unknown) => {
						if (stopped || asked !== resolves) return;
						listener({
							match: undefined,
							snapshot: {
								status: "error",
								error: errorMessage(reason),
								errorKind: "error",
							},
						});
					},
				);
			};
			resolve();
			const changes = client.subscribe(
				"connectors.projectConfigChanged",
				(event) => {
					if (event.project === project) resolve();
				},
			);
			// A watch asks again by itself after a restart; a resolve that
			// failed or found nothing is tried again.
			const restart = onRestart(() => {
				if (inner === undefined) resolve();
			});
			const { dispose } = track({
				dispose() {
					stopped = true;
					changes.dispose();
					restart.dispose();
					inner?.dispose();
				},
			});
			return {
				dispose,
				async refresh() {
					await inner?.refresh();
				},
			};
		},
	};
};

// A view's connector client: the access above and the list of connectors,
// with every watch and listener torn down when the view closes.
export const createViewConnectors = ({
	connectors,
	...access
}: ViewConnectorsOptions): ViewConnectors => ({
	list: () => connectors(),
	...createConnectorAccess(access),
});
