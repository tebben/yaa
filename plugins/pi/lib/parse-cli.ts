import type { AuthStatus } from "@yaa/plugin-api";

// `pi --version` prints `1.7.0` (Pi 1.7.0).
export const parseVersion = (stdout: string): string | undefined =>
	/^(\d+\.\d+\.\d+(?:-[\w.]+)?)(?:\s|$)/.exec(stdout.trim())?.[1];

// `pi --list-models` lists only the models it has credentials for, as a table
// under a `provider  model …` header, or prints that there are none (Pi
// 1.7.0). Pi signs in to each model provider on its own, so the account is
// the providers it has models of.
export const parseModelList = (stdout: string): AuthStatus => {
	const [header, ...rows] = stdout.trim().split("\n");
	if (header?.startsWith("No models available")) return { state: "signed-out" };
	if (header === undefined || !/^provider\s+model\b/.test(header)) {
		throw new Error(`Unexpected output of \`pi --list-models\`: ${stdout}`);
	}
	const providers = new Set(
		rows.flatMap((row) => row.split(/\s+/, 1).filter(Boolean)),
	);
	return providers.size === 0
		? { state: "signed-out" }
		: { state: "signed-in", account: [...providers].join(", ") };
};
