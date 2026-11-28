// Writes the licences of the packages the app ships into one file, which goes
// into every package. Electron's and Chromium's come with Electron.
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { outDir } from "./bundle.ts";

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

const LICENCE_FILE = /^(licen[cs]e|notice|copying|ofl)/i;

const texts = (folder: string) =>
	readdirSync(folder, { withFileTypes: true })
		.filter((entry) => entry.isFile() && LICENCE_FILE.test(entry.name))
		.map((entry) => readFileSync(join(folder, entry.name), "utf8").trim());

const licences = listed.parse(
	JSON.parse(
		execFileSync(
			"pnpm",
			["--recursive", "licenses", "list", "--prod", "--json"],
			{ encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
		),
	),
);

const notices = Object.entries(licences)
	.flatMap(([licence, packages]) =>
		packages.map(({ name, versions, paths }) =>
			[
				`${name} ${versions.join(", ")} (${licence})`,
				...(paths[0] === undefined ? [] : texts(paths[0])),
			].join("\n\n"),
		),
	)
	.sort();

writeFileSync(
	join(outDir, "third-party-licences.txt"),
	`${notices.join(`\n\n${"-".repeat(72)}\n\n`)}\n`,
);
