import { describe, expect, it } from "vitest";
import {
	configHosts,
	isHostName,
	parseEntries,
	parseStat,
	programScript,
	quote,
	sshProblem,
} from "../machine.ts";

describe("ssh commands", () => {
	it("quotes a word so a shell reads it as it is", () => {
		expect(quote("a b")).toBe("'a b'");
		expect(quote("it's $HOME")).toBe("'it'\\''s $HOME'");
	});

	it("writes the script that runs a program in a folder with variables", () => {
		expect(programScript({ command: "git", args: ["status"] })).toBe(
			"exec 'git' 'status'",
		);
		expect(
			programScript({
				command: "sh",
				args: ["-c", "echo hi"],
				cwd: "/my repo",
				env: { YAA_WORKTREE_INDEX: "2" },
			}),
		).toBe(
			"cd -- '/my repo' && exec env YAA_WORKTREE_INDEX='2' 'sh' '-c' 'echo hi'",
		);
		expect(() =>
			programScript({ command: "x", args: [], env: { "A;rm": "1" } }),
		).toThrow("Not a variable's name");
	});

	it("takes a configured name or user@host as a host, and no option", () => {
		expect(isHostName("build-box")).toBe(true);
		expect(isHostName("me@10.0.0.2")).toBe(true);
		expect(isHostName("-oProxyCommand=x")).toBe(false);
		expect(isHostName("a b")).toBe(false);
		expect(isHostName("")).toBe(false);
	});

	it("gives ssh's last line as what went wrong, without warnings", () => {
		expect(
			sshProblem(
				"Warning: Permanently added 'h' to the list of known hosts.\nme@h: Permission denied (publickey).\n",
			),
		).toBe("me@h: Permission denied (publickey).");
		expect(
			sshProblem("ssh: connect to host h port 22: Connection refused"),
		).toBe("connect to host h port 22: Connection refused");
		expect(sshProblem("")).toBe("ssh failed");
	});

	it("reads what stat and find print", () => {
		expect(parseStat("regular file/12/1700000000\n")).toEqual({
			kind: "file",
			size: 12,
			mtimeMs: 1_700_000_000_000,
		});
		expect(parseStat("symbolic link/3/1\n").kind).toBe("link");
		expect(parseStat("fifo/0/1\n").kind).toBe("other");
		expect(parseEntries("f a b.txt\0d src\0l link\0s sock\0")).toEqual([
			{ name: "a b.txt", kind: "file" },
			{ name: "src", kind: "folder" },
			{ name: "link", kind: "link" },
			{ name: "sock", kind: "other" },
		]);
	});

	it("lists the plain hosts of an ssh configuration, in its order", () => {
		expect(
			configHosts(
				[
					"# work",
					"Host build-box staging",
					"  HostName 10.0.0.2",
					"host=dev",
					"Host *.internal !bastion",
					"Host build-box",
					"Match host x",
				].join("\n"),
			),
		).toEqual(["build-box", "staging", "dev"]);
	});
});
