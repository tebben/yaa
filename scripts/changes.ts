// What a change needs checked beyond the static checks, from the files it
// changes since it left main (docs/spec/13-repo-conventions.md). CI and the
// pre-push hook both ask this, so a push checks what CI will.
//
// `node scripts/changes.ts` prints the answer as GitHub step outputs;
// `--all` asks for everything, as main does.
import { execFileSync } from "node:child_process";

export type Checks = {
	// None, the packages changed and those that depend on them, or all.
	tests: "none" | "changed" | "all";
	smoke: boolean;
	// Building a package and smoke testing it.
	package: boolean;
};

export const ALL: Checks = { tests: "all", smoke: true, package: true };

const IN_PACKAGE = /^(apps|packages|plugins)\/[^/]+\//;
const PACKAGE_TEST = /^(apps|packages|plugins)\/[^/]+\/tests\//;
// What the packages are made from besides the code the smoke test runs.
const PACKAGING = [
	/(^|\/)package\.json$/,
	/^pnpm-(lock|workspace)\.yaml$/,
	/^\.nvmrc$/,
	/^patches\//,
	// The app, but not the smoke test's scripts: the smoke test runs them.
	/^apps\/desktop\/(?!scripts\/smoke(\/|\.ts$))/,
	/^packages\/plugin-build\//,
	/^\.github\/workflows\/package\.yml$/,
	/^\.github\/build-image\//,
];

// Prose: the docs check reads it, nothing runs it. The design tokens are the
// source of generated code.
const isDocs = (file: string) =>
	file !== "docs/design/tokens.json" &&
	(file.endsWith(".md") || file.startsWith("docs/"));

export const checksFor = (files: readonly string[]): Checks => {
	const code = files.filter((file) => !isDocs(file));
	const runs = code.filter((file) => !PACKAGE_TEST.test(file));
	return {
		// pnpm's filter sees only packages, so a file outside them, such as the
		// lockfile or a shared config, tests everything.
		tests: code.some((file) => !IN_PACKAGE.test(file))
			? "all"
			: code.length > 0
				? "changed"
				: "none",
		smoke: runs.length > 0,
		package: runs.some((file) => PACKAGING.some((input) => input.test(file))),
	};
};

// The files the commit changes since it left main.
export const changedFiles = () => {
	const git = (...args: string[]) =>
		execFileSync("git", args, { encoding: "utf8" }).trim();
	const base = git("merge-base", "origin/main", "HEAD");
	return git("diff", "--name-only", base, "HEAD").split("\n").filter(Boolean);
};

if (import.meta.main) {
	const checks = process.argv.includes("--all")
		? ALL
		: checksFor(changedFiles());
	for (const [name, value] of Object.entries(checks)) {
		console.log(`${name}=${value}`);
	}
}
