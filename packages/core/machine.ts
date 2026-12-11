export {
	createHostPrograms,
	type HostPrograms,
} from "./lib/machine/host-programs.ts";
export { localMachine } from "./lib/machine/local-machine.ts";
export type {
	FileKind,
	FileStat,
	Machine,
	MachineEnv,
	MachineFiles,
	MachineProcess,
	ProcessEnd,
	RunOptions,
	RunResult,
	StartOptions,
	TreeWatcher,
	TreeWatcherOptions,
} from "./lib/machine/machine.ts";
export { createMachines, type Machines } from "./lib/machine/machines.ts";
export {
	configHosts,
	isHostName,
	parseEntries,
	parseStat,
	programScript,
	quote,
	sshProblem,
} from "./lib/machine/ssh-command.ts";
export {
	createSshMachine,
	type SshMachine,
} from "./lib/machine/ssh-machine.ts";
