// The app's own URL scheme. The built renderer is served from yaa://app/
// and plugin files from yaa://plugins/<id>/, so the page has a real origin
// for the CSP and plugin modules come from a host the CSP names.
export const appScheme = "yaa";
export const appOrigin = `${appScheme}://app`;
export const pluginsOrigin = `${appScheme}://plugins`;

export const pluginFileUrl = (
	plugin: string,
	path: string,
	version?: number,
) =>
	version === undefined || version <= 0
		? `${pluginsOrigin}/${plugin}/${path}`
		: `${pluginsOrigin}/${plugin}/${path}?v=${version}`;

// Artifacts agents publish, each stored version a host of its own:
// yaa-artifact://<folder>/<file> (docs/spec/05-agents-chat.md).
export const artifactScheme = "yaa-artifact";

// The originals the knowledge base keeps, each by its SHA-256:
// yaa-kb://blob/<hash>, for the Knowledge section's viewer
// (docs/spec/16-knowledge-base.md, Viewer).
export const kbFileScheme = "yaa-kb";
export const kbFileUrl = (hash: string) => `${kbFileScheme}://blob/${hash}`;
