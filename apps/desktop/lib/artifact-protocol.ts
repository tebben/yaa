import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { artifactScheme } from "@yaa/contracts/app-urls";
import { net, protocol } from "electron";
import { inside, notFound } from "./app-protocol.ts";

// The folder names core gives stored artifacts
// (packages/core/lib/artifacts/artifact-store.ts).
const FOLDER = /^[0-9a-f]{24}$/;

// Serves yaa-artifact://<folder>/<file> from the artifacts core keeps in
// `dir` (docs/spec/05-agents-chat.md). Only `page` may read them across
// origins, so one artifact's page cannot read another's.
export const serveArtifactScheme = (dir: string, page: string) => {
	protocol.handle(artifactScheme, async (request) => {
		const url = new URL(request.url);
		if (!FOLDER.test(url.host)) return notFound();
		const file = inside(join(dir, url.host), url.pathname);
		if (file === undefined) return notFound();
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
