import { existsSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import {
	appScheme,
	artifactScheme,
	kbFileScheme,
} from "@yaa/contracts/app-urls";
import { net, protocol } from "electron";

// Must run before the app is ready, once for every scheme. CORS is enabled
// so the Vite dev server's page can import plugin modules in dev mode, and
// read an artifact's text. Artifacts stream, for videos, and the KB's
// originals, for PDFs the viewer reads in parts.
export const registerSchemes = () => {
	protocol.registerSchemesAsPrivileged([
		{
			scheme: appScheme,
			privileges: {
				standard: true,
				secure: true,
				supportFetchAPI: true,
				corsEnabled: true,
				// Keeps the compiled JavaScript of the renderer and the plugins
				// for later launches; Chromium does that for http(s) only.
				codeCache: true,
			},
		},
		{
			scheme: artifactScheme,
			privileges: {
				standard: true,
				secure: true,
				supportFetchAPI: true,
				corsEnabled: true,
				stream: true,
			},
		},
		{
			scheme: kbFileScheme,
			privileges: {
				standard: true,
				secure: true,
				supportFetchAPI: true,
				corsEnabled: true,
				stream: true,
			},
		},
	]);
};

export const notFound = () => new Response("Not found", { status: 404 });

// The file at `path` inside `dir`, or undefined when the path leaves it.
export const inside = (dir: string, path: string): string | undefined => {
	const file = resolve(dir, `.${decodeURIComponent(path)}`);
	const rest = relative(dir, file);
	return rest.startsWith(`..${sep}`) || rest === ".." ? undefined : file;
};

type Folders = {
	// The built renderer, served from yaa://app/. Undefined in dev mode,
	// where the Vite dev server serves it.
	renderer: string | undefined;
	// The folders of plugins, served from yaa://plugins/<id>/. Of two plugins
	// of one id the earlier folder's is served, as core loads it.
	plugins: readonly string[];
};

// The file at yaa://plugins/<id>/…, in the folder that has the plugin.
const pluginFile = (
	roots: readonly string[],
	path: string,
): string | undefined => {
	for (const root of roots) {
		const file = inside(root, path);
		const id = path.split("/")[1];
		if (file !== undefined && id && existsSync(join(root, id))) return file;
	}
	return undefined;
};

export const serveAppScheme = ({ renderer, plugins }: Folders) => {
	protocol.handle(appScheme, async (request) => {
		const url = new URL(request.url);
		if (url.host === "app" && renderer !== undefined) {
			const file = inside(renderer, url.pathname);
			return file === undefined
				? notFound()
				: net.fetch(pathToFileURL(file).toString());
		}
		if (url.host === "plugins") {
			const file = pluginFile(plugins, url.pathname);
			if (file === undefined) return notFound();
			const response = await net.fetch(pathToFileURL(file).toString());
			// Plugin files are the app's own and secret to no one; the header
			// lets the dev server's page load them as modules.
			const headers = new Headers(response.headers);
			headers.set("Access-Control-Allow-Origin", "*");
			headers.set("Cache-Control", "no-store");
			return new Response(response.body, {
				status: response.status,
				headers,
			});
		}
		return notFound();
	});
};
