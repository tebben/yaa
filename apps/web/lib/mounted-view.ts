import type { Component } from "svelte";

// What the host of a plugin's view draws. `version` goes up with each load and
// hot reload, so the host's error boundary resets and mounts the new one.
export type MountedViewState<C, P extends Record<string, unknown>> = {
	version: number;
	title: string;
} & (
	| { status: "loading" }
	| { status: "ready"; context: C; component: Component<P> }
	| { status: "error"; message: string }
);

// One view of a plugin as it opens: reactive state for what the host draws,
// render error reporting, and what to dispose when it closes.
export type MountedView<C, P extends Record<string, unknown>> = {
	readonly state: MountedViewState<C, P>;
	reportRenderError(error: unknown): void;
	dispose(): void;
};
