import * as z from "zod";

// What a connector contributes and reports across core, the plugin host and the
// renderer (docs/spec/04-connectors.md).

export const connectorCategory = z.enum([
	"source-control",
	"issue-tracker",
	"messages",
	"files",
]);

// A sign-in waiting on the user at the service's page, as Microsoft's
// device code flow does: the code to enter there, until `expiresAt`.
export const deviceSignIn = z.object({
	code: z.string().min(1),
	url: z.string().min(1),
	expiresAt: z.number(),
});

// One host configured in a CLI connector such as `gh` or `glab`.
export const connectorHost = z.strictObject({
	host: z.string().min(1),
	account: z.string().optional(),
	state: z.enum(["connected", "error"]),
	problem: z.string().optional(),
});

// What a connector's `authStatus`, `signIn` and `signOut` return.
export const connectorAuthStatus = z.discriminatedUnion("state", [
	z.strictObject({
		state: z.literal("connected"),
		account: z.string().optional(),
		hosts: z.array(connectorHost).optional(),
		details: z.record(z.string(), z.string()).optional(),
	}),
	z.strictObject({
		state: z.literal("signed-out"),
		how: z.string().optional(),
		hosts: z.array(connectorHost).optional(),
		details: z.record(z.string(), z.string()).optional(),
		device: deviceSignIn.optional(),
	}),
]);

// A connector as core and the Settings page report it.
export const connectorReport = z.discriminatedUnion("state", [
	z.object({ state: z.literal("missing"), problem: z.string() }),
	z.object({
		state: z.literal("signed-out"),
		version: z.string().optional(),
		how: z.string(),
		hosts: z.array(connectorHost).optional(),
		details: z.record(z.string(), z.string()).optional(),
		device: deviceSignIn.optional(),
	}),
	z.object({
		state: z.literal("connected"),
		version: z.string().optional(),
		account: z.string().optional(),
		hosts: z.array(connectorHost).optional(),
		details: z.record(z.string(), z.string()).optional(),
	}),
	z.object({ state: z.literal("failed"), problem: z.string() }),
]);

export const connectorErrorKind = z.enum([
	"rate-limit",
	"auth",
	"not-found",
	"error",
]);
export type ConnectorErrorKind = z.infer<typeof connectorErrorKind>;

// A typed error thrown inside a connector implementation so core's cache can
// apply rate-limit waits, auth backoff or not-found handling cleanly across the
// plugin-host boundary.
export class ConnectorError extends Error {
	readonly kind: ConnectorErrorKind;
	readonly retryAfterMs: number | undefined;

	constructor(
		kind: ConnectorErrorKind,
		message: string,
		retryAfterMs?: number,
	) {
		super(message);
		this.name = "ConnectorError";
		this.kind = kind;
		this.retryAfterMs = retryAfterMs;
	}
}

// The sign-in state from the hosts a host's CLI reports: connected as the
// account of `preferred` when signed in there, else of the first host signed
// in; signed out, with `how` to sign in, when none is.
export const hostsAuthStatus = (
	hosts: readonly ConnectorHost[],
	{ preferred, how }: { preferred: string; how: string },
): ConnectorAuthStatus => {
	const connected =
		hosts.find(
			(entry) => entry.host === preferred && entry.state === "connected",
		) ?? hosts.find((entry) => entry.state === "connected");
	if (connected === undefined) {
		return {
			state: "signed-out",
			how,
			...(hosts.length > 0 ? { hosts: [...hosts] } : {}),
		};
	}
	return {
		state: "connected",
		...(connected.account === undefined ? {} : { account: connected.account }),
		hosts: [...hosts],
	};
};

export const connectorCallResult = z.discriminatedUnion("ok", [
	z.object({ ok: z.literal(true), result: z.unknown() }),
	z.object({
		ok: z.literal(false),
		kind: connectorErrorKind,
		message: z.string(),
		retryAfterMs: z.number().int().nonnegative().optional(),
	}),
]);

export const keyringStatus = z.object({
	available: z.boolean(),
	backend: z.string(),
});

export const cachePriority = z.enum(["active", "background"]);

export const cacheSnapshot = z.object({
	status: z.enum(["idle", "loading", "ready", "error"]),
	data: z.unknown().optional(),
	updatedAt: z.number().optional(),
	error: z.string().optional(),
	errorKind: connectorErrorKind.optional(),
	rateLimitedUntil: z.number().optional(),
});

// Per-project connector overrides stored in SQLite until M6 project settings.
export const projectConnectorConfig = z.object({
	sourceControl: z.string().nullable(),
	issueTracker: z.string().nullable(),
	config: z.record(z.string(), z.unknown()),
});

export type ConnectorCategory = z.infer<typeof connectorCategory>;
export type DeviceSignIn = z.infer<typeof deviceSignIn>;
export type ConnectorHost = z.infer<typeof connectorHost>;
export type ConnectorAuthStatus = z.infer<typeof connectorAuthStatus>;
export type ConnectorReport = z.infer<typeof connectorReport>;
export type ConnectorCallResult = z.infer<typeof connectorCallResult>;
export type KeyringStatus = z.infer<typeof keyringStatus>;
export type CachePriority = z.infer<typeof cachePriority>;
export type CacheSnapshot = z.infer<typeof cacheSnapshot>;
export type ProjectConnectorConfig = z.infer<typeof projectConnectorConfig>;
