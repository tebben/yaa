import { type UtilityProcess, utilityProcess } from "electron";

export type ForkNode = (
	entry: string,
	serviceName: string,
	env: NodeJS.ProcessEnv,
) => UtilityProcess;

// Forks a bundle as a utilityProcess through `boot`, which keeps its compiled
// code in `cacheDir` between launches.
export const forkNode =
	(boot: string, cacheDir: string): ForkNode =>
	(entry, serviceName, env) =>
		utilityProcess.fork(boot, [cacheDir, entry], {
			serviceName,
			stdio: "inherit",
			env,
		});
