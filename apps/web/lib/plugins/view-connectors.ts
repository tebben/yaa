import type { CacheSnapshot } from "@yaa/contracts/connectors";
import { errorMessage } from "@yaa/contracts/errors";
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
import type { TypedCacheSnapshot, ViewConnectors } from "@yaa/plugin-api/ui";
import type { CoreConnection } from "../core-connection.ts";

export type ViewConnectorsOptions = {
	core: CoreConnection;
	connectors: () => Promise<readonly PluginConnector[]>;
	track(disposable: Disposable): Disposable;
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

// Creates a view-scoped connector client bound to `track` so every watch and
// listener tears down when the view closes.
export const createViewConnectors = ({
	core,
	connectors,
	track,
}: ViewConnectorsOptions): ViewConnectors => {
	const { client, onRestart } = core;

	return {
		list: () => connectors(),
		status: (connector) => client.request("connectors.inspect", { connector }),
		async sourceControlFor(project) {
			const { match } = await client.request(
				"connectors.resolveSourceControl",
				{
					project,
				},
			);
			return match ?? undefined;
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
};
