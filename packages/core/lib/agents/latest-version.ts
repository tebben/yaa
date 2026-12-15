import * as z from "zod";

const TIMEOUT_MS = 10_000;

const latest = z.object({ version: z.string().min(1) });

// The version npm tags latest for a package, which is the agent's latest
// where its provider updates it from npm.
export const latestNpmVersion = async (
	name: string,
	fetchUrl: typeof fetch = fetch,
): Promise<string> => {
	const path = name.startsWith("@") ? name.replace("/", "%2f") : name;
	const response = await fetchUrl(`https://registry.npmjs.org/${path}/latest`, {
		signal: AbortSignal.timeout(TIMEOUT_MS),
	});
	if (!response.ok) {
		throw new Error(`npm answered ${response.status} for ${name}`);
	}
	return latest.parse(await response.json()).version;
};
