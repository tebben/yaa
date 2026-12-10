import { spawn } from "node:child_process";

// The three type checks read separate programs, so they run side by side.
// Each one's output is printed whole once it ends, so they do not mix.
const programs = [
	["tsc", "-p", "."],
	["tsc", "-p", "tsconfig.preload.json"],
	["svelte-check", "--tsconfig", "./tsconfig.web.json"],
];

const run = ([command, ...args]: string[]) =>
	new Promise<boolean>((resolve) => {
		if (command === undefined) throw new Error("No command");
		const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
		const output: Buffer[] = [];
		child.stdout.on("data", (chunk: Buffer) => output.push(chunk));
		child.stderr.on("data", (chunk: Buffer) => output.push(chunk));
		child.on("error", (error) => {
			console.error(`Could not run ${command}: ${error.message}`);
			resolve(false);
		});
		child.on("close", (code) => {
			const text = Buffer.concat(output).toString().trim();
			if (text !== "") console.log(`${[command, ...args].join(" ")}\n${text}`);
			resolve(code === 0);
		});
	});

const passed = await Promise.all(programs.map(run));
if (passed.includes(false)) process.exit(1);
