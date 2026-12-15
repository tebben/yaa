// A model server's base URL from what the user typed: `http://` where no
// scheme is given and `/v1` where no path is, as OpenAI-compatible servers
// such as Ollama, LM Studio and llama-server serve it there.
export const serverUrl = (typed: string): string => {
	const trimmed = typed.trim();
	const url = new URL(
		/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`,
	);
	if (url.protocol !== "http:" && url.protocol !== "https:") {
		throw new Error("A server's address starts with http:// or https://");
	}
	if (url.pathname === "/") url.pathname = "/v1";
	url.search = "";
	url.hash = "";
	return url.toString().replace(/\/+$/, "");
};

// Whether the server runs on this computer, so private knowledge spaces may
// always use it.
export const isLocalUrl = (url: string): boolean => {
	const host = new URL(url).hostname;
	return (
		host === "localhost" ||
		host.endsWith(".localhost") ||
		host === "[::1]" ||
		/^127\.\d+\.\d+\.\d+$/.test(host)
	);
};
