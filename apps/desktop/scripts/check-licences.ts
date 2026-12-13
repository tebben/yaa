// Fails when a package the app ships has a licence outside the allow-list
// (docs/spec/11-platform-services.md, Plugin API versions and licence). A
// licence expression passes when one of its choices is all allowed licences.
import { shippedLicences } from "./licences.ts";

// Permissive licences, and OFL for the fonts.
const ALLOWED = new Set([
	"MIT",
	"MIT-0",
	"ISC",
	"0BSD",
	"BSD-2-Clause",
	"BSD-3-Clause",
	"Apache-2.0",
	"BlueOak-1.0.0",
	"Python-2.0",
	"Unlicense",
	"OFL-1.1",
]);

// Packages whose manifest names no licence, or none pnpm reads, with the
// licence their own licence file gives.
const READ_BY_HAND: Readonly<Record<string, string>> = {
	khroma: "MIT, in its license file",
};

// "(MIT OR Apache-2.0)" and the like: any choice whose parts are all allowed.
const allowed = (expression: string): boolean =>
	expression
		.replaceAll(/[()]/g, "")
		.split(/\s+OR\s+/)
		.some((choice) =>
			choice.split(/\s+AND\s+/).every((licence) => ALLOWED.has(licence.trim())),
		);

const licences = shippedLicences();

const refused = Object.entries(licences).flatMap(([licence, packages]) =>
	allowed(licence)
		? []
		: packages
				.filter(({ name }) => READ_BY_HAND[name] === undefined)
				.map(
					({ name, versions }) => `${name} ${versions.join(", ")}: ${licence}`,
				),
);

if (refused.length > 0) {
	console.error(
		`These packages have a licence outside the allow-list in apps/desktop/scripts/check-licences.ts:\n${refused.join("\n")}`,
	);
	process.exit(1);
}
