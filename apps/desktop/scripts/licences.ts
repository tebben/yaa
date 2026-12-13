// The licences of the packages the app ships, as pnpm lists them.
import { execFileSync } from "node:child_process";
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
export const shippedLicences = () =>
	listed.parse(
		JSON.parse(
			execFileSync(
				"pnpm",
				["--recursive", "licenses", "list", "--prod", "--json"],
				{ encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
			),
		),
	);
