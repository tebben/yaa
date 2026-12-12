// Fails when a program or native module in the packaged app needs a newer
// glibc than releases run on, which a build on a newer system would cause.
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { newer, newestGlibc, type Version } from "../glibc.ts";

const NEEDED: Version = [2, 35];

const unpacked = join(
	import.meta.dirname,
	"../release/linux-unpacked/resources/app.asar.unpacked",
);
const binaries = readdirSync(unpacked, { recursive: true, encoding: "utf8" })
	.filter(
		(path) =>
			path.endsWith(".node") ||
			path.endsWith("/bin/rg") ||
			path.endsWith("/vec0.so"),
	)
	.map((path) => join(unpacked, path));
if (binaries.length === 0) throw new Error(`No binaries in ${unpacked}`);

const tooNew = binaries.flatMap((binary) => {
	const version = newestGlibc(
		execFileSync("objdump", ["-T", binary], { encoding: "utf8" }),
	);
	return version !== undefined && newer(version, NEEDED)
		? [`${binary} needs glibc ${version.join(".")}`]
		: [];
});

if (tooNew.length > 0) {
	for (const problem of tooNew) console.error(problem);
	process.exit(1);
}
console.log(
	`${binaries.length} binaries run on glibc ${NEEDED.join(".")} or older.`,
);
