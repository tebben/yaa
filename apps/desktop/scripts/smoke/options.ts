// The smoke test's command line: `smoke.ts [program] [--scenario <name>]...`.
// A program runs a packaged app in place of the build in dist; scenarios
// pick which run, all by default.
import { parseArgs } from "node:util";

const { values, positionals } = parseArgs({
	options: { scenario: { type: "string", multiple: true } },
	allowPositionals: true,
});

export const program: string | undefined = positionals[0];
export const chosen: readonly string[] = values.scenario ?? [];
