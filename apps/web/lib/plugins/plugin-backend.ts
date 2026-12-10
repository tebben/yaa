import {
	type Disposable,
	eventSchema,
	ProtocolError,
	resultSchema,
	safeParse,
} from "@yaa/contracts/protocol";
import type { PanelSettings, PluginBackendClient } from "@yaa/plugin-api/ui";
import type { CoreClient } from "../core-connection.ts";

// Tracks disposables registered by a plugin view or section and clears them
// together when the view closes or hot-reloads.
export const createTracking = () => {
	const registered = new Set<Disposable>();
	let disposed = false;
	return {
		// What is tracked once its owner is gone, as a watch started when a
		// lookup answers late, ends at once.
		track(disposable: Disposable): Disposable {
			if (disposed) {
				disposable.dispose();
				return { dispose() {} };
			}
			registered.add(disposable);
			return {
				dispose() {
					if (registered.delete(disposable)) disposable.dispose();
				},
			};
		},
		dispose() {
			disposed = true;
			for (const disposable of registered) disposable.dispose();
			registered.clear();
		},
	};
};

// Creates a typed backend client for one plugin, bound to its view's disposal.
export const createPluginBackend =
	(
		client: CoreClient,
		plugin: string,
		track: (disposable: Disposable) => Disposable,
	) =>
	<P extends Parameters<typeof resultSchema>[0]>(
		protocol: P,
	): PluginBackendClient<P> => ({
		async request(method, params) {
			const reply = await client.request("plugins.call", {
				plugin,
				method,
				params,
			});
			const parsed = safeParse(resultSchema(protocol, method), reply.result);
			if (parsed.success) return parsed.data;
			throw new ProtocolError(
				"invalid_result",
				`Invalid result for ${method}: ${parsed.error.message}`,
			);
		},
		subscribe(event, listener) {
			const schema = eventSchema(protocol, event);
			return track(
				client.subscribe("plugins.event", (sent) => {
					if (sent.plugin !== plugin || sent.event !== event) return;
					const parsed = safeParse(schema, sent.payload);
					// The plugin is both ends: a bad payload is its bug.
					if (!parsed.success) throw parsed.error;
					listener(parsed.data);
				}),
			);
		},
		onRestart: (listener) =>
			track(client.subscribe("plugins.reset", () => listener())),
	});

// Wraps `settings` for one plugin view or section so listeners dispose cleanly
// and writes stay inside the plugin's own namespace.
export const createPluginSettings = (
	settings: PanelSettings,
	plugin: string,
	track: (disposable: Disposable) => Disposable,
): PanelSettings => ({
	watch: (listener) => track(settings.watch(listener)),
	set(key, value) {
		if (!key.startsWith(`${plugin}.`)) {
			throw new Error(`Plugin ${plugin} cannot write the setting ${key}`);
		}
		settings.set(key, value);
	},
});
