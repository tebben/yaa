// Model servers: OpenAI-compatible servers the user adds, whose models pick
// like an agent's for generated text and the knowledge base
// (docs/spec/05-agents-chat.md, Model servers). Part of the core protocol.
import * as z from "zod";

const name = z.string().trim().min(1).max(60);

// A server as the user added it. Its key, if it has one, stays in the OS
// keyring; `hasKey` says whether there is one. `local` is derived from the
// address: a server on this computer, which private knowledge spaces may
// always use. A server elsewhere may only with `private` on.
export const modelServer = z.object({
	id: z.string(),
	name,
	url: z.string(),
	private: z.boolean(),
	local: z.boolean(),
	hasKey: z.boolean(),
});

// A model a server lists.
export const serverModel = z.object({ value: z.string(), label: z.string() });

// What asking a server for its models found. `problem` says what went wrong
// and `signIn` that the server wants a key, or another one.
export const serverReport = z.discriminatedUnion("state", [
	z.object({ state: z.literal("online"), models: z.array(serverModel) }),
	z.object({
		state: z.literal("offline"),
		problem: z.string(),
		signIn: z.boolean(),
	}),
]);

// What the user enters to add or change a server. A key of null takes the
// kept one away; left out, it stays as it is.
export const serverInput = z.object({
	name,
	url: z.string().trim().min(1),
	key: z.string().trim().min(1).nullable().exactOptional(),
	private: z.boolean(),
});

export const modelServerRequests = {
	// The servers, in the order they were added; `servers.changed` says when
	// the list changes.
	"servers.list": {
		params: z.object({}),
		result: z.object({ servers: z.array(modelServer) }),
	},
	// Asks a server for its models, anew on each call.
	"servers.check": {
		params: z.object({ id: z.string() }),
		result: serverReport,
	},
	// Asks the server at an address for its models before it is added, with
	// the key typed, or else the kept one of the server `id`.
	"servers.probe": {
		params: z.object({
			url: z.string(),
			key: z.string().exactOptional(),
			id: z.string().exactOptional(),
		}),
		result: z.object({
			url: z.string(),
			local: z.boolean(),
			report: serverReport,
		}),
	},
	// Adds a server, or with `id` changes one.
	"servers.save": {
		params: z.object({ id: z.string().exactOptional(), server: serverInput }),
		result: modelServer,
	},
	// Removes the server and its key.
	"servers.remove": {
		params: z.object({ id: z.string() }),
		result: z.object({}),
	},
};

export const modelServerEvents = {
	"servers.changed": z.object({}),
};

export type ModelServer = z.infer<typeof modelServer>;
export type ServerModel = z.infer<typeof serverModel>;
export type ServerReport = z.infer<typeof serverReport>;
export type ServerInput = z.infer<typeof serverInput>;
