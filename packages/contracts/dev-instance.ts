// Which dev instance of the app a process belongs to. A yaa worktree of this
// repository gets its own, from the worktree's index, so two can run side by
// side (docs/spec/12-stack-packaging.md).
const VITE_PORT = 5173;

export type DevInstance = {
	// The app's name in dev mode, which names its data and log folders.
	name: string;
	// The port of the Vite dev server.
	port: number;
};

export const devInstance = (worktreeIndex: string | undefined): DevInstance => {
	const index = Number(worktreeIndex ?? 0);
	if (!Number.isInteger(index) || index < 0) {
		throw new Error(`Not a worktree index: ${worktreeIndex}`);
	}
	return {
		name: index === 0 ? "yaa-dev" : `yaa-dev-${index}`,
		port: VITE_PORT + index,
	};
};
