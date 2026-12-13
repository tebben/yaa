// The licences of the packages the app ships, as pnpm lists them.
import spawn from "cross-spawn";
import { z } from "zod";

const listed = z.record(
	z.string(),
	z.array(
		z.object({
			name: z.string(),
			versions: z.array(z.string()),
			paths: z.array(z.string()),
		}),
	),
);

// By licence expression, such as "MIT" or "(MIT OR Apache-2.0)".
// cross-spawn runs pnpm on Windows too, where it is a batch file.
export const shippedLicences = () => {
	const { stdout, status, error } = spawn.sync(
		"pnpm",
		["--recursive", "licenses", "list", "--prod", "--json"],
		{ encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
	);
	// cross-spawn leaves the error null, not undefined, after a start.
	if (error instanceof Error) throw error;
	if (status !== 0) throw new Error(`pnpm licenses list exited with ${status}`);
	return listed.parse(JSON.parse(stdout));
};
