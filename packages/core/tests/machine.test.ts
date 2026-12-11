import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
	configHosts,
	createHostPrograms,
	isHostName,
	localMachine,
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

describe("createHostPrograms", () => {
	const homes: string[] = [];
	afterEach(async () => {
		for (const home of homes.splice(0)) {
			await rm(home, { recursive: true, force: true });
		}
	});
	// This machine stands in for the host, with a home folder of its own.
	const host = async () => {
		const home = await mkdtemp(join(tmpdir(), "yaa-host-"));
		homes.push(home);
		return {
			home,
			programs: createHostPrograms(
				{
					...localMachine,
					host: "box",
					home,
					shell: "/bin/sh",
					connect: async () => {},
				},
				(path) => localMachine.files.read(path),
			),
		};
	};

	it("reads the PATH once, from the host's shell as an interactive login one", async () => {
		const home = await mkdtemp(join(tmpdir(), "yaa-host-"));
		homes.push(home);
		// A shell that adds to PATH only as an interactive one, as ~/.zshrc does.
		const shell = join(home, "shell");
		const calls = join(home, "calls");
		await writeFile(
			shell,
			`#!/bin/sh\necho "$1" >> ${calls}\n[ "$1" = -ilc ] && PATH="/from-rc:$PATH"\nexec /bin/sh -c "$2"\n`,
			{ mode: 0o755 },
		);
		// The host says its shell only once connected.
		const machine = {
			...localMachine,
			host: "box",
			home,
			shell: "/bin/sh",
			connect: async () => {
				machine.shell = shell;
			},
		};
		const programs = createHostPrograms(machine, (path) =>
			localMachine.files.read(path),
		);
		const [first, second] = await Promise.all([
			programs.path(),
			programs.path(),
		]);
		expect(first).toMatch(/^\/from-rc:/);
		expect(second).toBe(first);
		expect(await programs.path()).toBe(first);
		expect(await readFile(calls, "utf8")).toBe("-ilc\n");
	});

	it("finds and runs a program with the PATH of the login shell", async () => {
		const { programs } = await host();
		const sh = await programs.find("sh");
		expect(sh).toMatch(/^\/.*\/sh$/);
		expect(await programs.find("no-such-program-of-yaa")).toBeUndefined();
		expect(
			await programs.run(sh ?? "", ["-c", 'cat; echo "$A" >&2; exit 3'], {
				input: "in",
				env: { A: "b" },
			}),
		).toEqual({ code: 3, stdout: "in", stderr: "b\n" });
		// A program that exits before reading stdin closes the pipe (EPIPE).
		expect(
			await programs.run(sh ?? "", ["-c", "exit 0"], {
				input: "x".repeat(256 * 1024),
			}),
		).toEqual({ code: 0, stdout: "", stderr: "" });
		await expect(
			programs.run(sh ?? "", ["-c", "sleep 5"], { timeoutMs: 100 }),
		).rejects.toThrow("took more than 100 ms on box");
	});

	it("reads a leading ~ as the home folder there", async () => {
		const { programs, home } = await host();
		expect(programs.resolved("~/.agent/a")).toBe(`${home}/.agent/a`);
		expect(programs.resolved("/etc/a")).toBe("/etc/a");
	});

	it("copies a script to the host once per content and runs it with node there", async () => {
		const { programs, home } = await host();
		const script = join(home, "agent.js");
		await writeFile(script, 'console.log("one")');
		const first = await programs.nodeLaunch(script, ["--flag"], { A: "b" });
		expect(first.command).toMatch(/\/node$/);
		const [copy = "", ...rest] = first.args;
		expect(copy).toMatch(
			new RegExp(`^${home}/\\.cache/yaa/programs/agent-[0-9a-f]{16}\\.mjs$`),
		);
		expect(rest).toEqual(["--flag"]);
		expect(first.env["A"]).toBe("b");
		expect(await readFile(copy, "utf8")).toBe('console.log("one")');
		expect((await programs.nodeLaunch(script, [], {})).args).toEqual([copy]);
		await writeFile(script, 'console.log("two")');
		const [changed] = (await programs.nodeLaunch(script, [], {})).args;
		expect(changed).not.toBe(copy);
	});
});
