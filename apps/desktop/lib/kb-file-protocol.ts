import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { kbFileScheme } from "@yaa/contracts/app-urls";
import { net, protocol } from "electron";
import { notFound } from "./app-protocol.ts";

// The names the KB gives its originals (packages/kb/lib/blobs.ts).
const HASH = /^\/([0-9a-f]{64})$/;

// Serves yaa-kb://blob/<hash>, an original the KB keeps in `dir`, to the
// app's page alone, for the Knowledge section's viewer.
export const serveKbFileScheme = (dir: string, page: string) => {
	protocol.handle(kbFileScheme, async (request) => {
		const url = new URL(request.url);
		const hash = HASH.exec(url.pathname)?.[1];
		if (url.host !== "blob" || hash === undefined) return notFound();
		const file = join(dir, "blobs", hash.slice(0, 2), hash.slice(2));
		const response = await net.fetch(pathToFileURL(file).toString(), {
			headers: request.headers,
		});
		const headers = new Headers(response.headers);
		headers.set("Access-Control-Allow-Origin", page);
		return new Response(response.body, {
			status: response.status,
			headers,
		});
	});
};
