// `agy --version` prints `1.5.20` (Antigravity CLI 1.5.20).
export const parseVersion = (stdout: string): string | undefined =>
	/^(\d+\.\d+\.\d+(?:-[\w.]+)?)(?:\s|$)/.exec(stdout.trim())?.[1];
