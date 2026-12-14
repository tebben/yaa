import {
	artifactScheme,
	kbFileScheme,
	pluginsOrigin,
} from "@yaa/contracts/app-urls";

const artifacts = `${artifactScheme}:`;
const kbFiles = `${kbFileScheme}:`;

// The renderer's CSP. Scripts only from the app itself and its plugin
// folders, which also serve plugin styles and icons. Inline styles are
// allowed because Svelte transitions, dockview's sashes and Vite's dev CSS
// set them; scripts are the part that matters. A plugin's CSS may carry fonts
// as data URLs.
// Artifacts show as images, videos and frames, and their text is read; the
// KB's originals show as images and PDFs. In
// dev mode, connect-src also allows the Vite dev server's HMR socket, and
// nothing else.
export const contentSecurityPolicy = (devServerUrl: string | undefined) => {
	const connect = ["'self'", artifacts, kbFiles];
	if (devServerUrl !== undefined) {
		const url = new URL(devServerUrl);
		connect.push(`ws://${url.host}`);
	}
	return [
		"default-src 'self'",
		`script-src 'self' ${pluginsOrigin}`,
		`style-src 'self' 'unsafe-inline' ${pluginsOrigin}`,
		`img-src 'self' data: ${pluginsOrigin} ${artifacts} ${kbFiles}`,
		`media-src ${artifacts}`,
		`frame-src ${artifacts}`,
		"font-src 'self' data:",
		`connect-src ${connect.join(" ")}`,
		"object-src 'none'",
		"base-uri 'none'",
		"form-action 'none'",
		"frame-ancestors 'none'",
	].join("; ");
};

// An artifact's CSP (docs/decisions/0109-artifacts.md): what it holds runs,
// but nothing comes from or goes to the network, and only the app's page
// may frame it. Its frame is sandboxed, so it cannot reach the app either.
export const artifactPolicy = (page: string) =>
	[
		"default-src 'self' data: blob:",
		"script-src 'self' 'unsafe-inline' 'unsafe-eval' data: blob:",
		"style-src 'self' 'unsafe-inline' data: blob:",
		"img-src 'self' data: blob:",
		"font-src 'self' data:",
		"media-src 'self' data: blob:",
		"connect-src 'self' data: blob:",
		"worker-src 'self' data: blob:",
		"frame-src 'self' data: blob:",
		"form-action 'none'",
		"base-uri 'self'",
		`frame-ancestors ${page}`,
	].join("; ");
