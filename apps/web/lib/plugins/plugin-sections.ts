import type {
	PluginStorage,
	SectionContext,
	SectionProps,
} from "@yaa/plugin-api/ui";
import type { Component } from "svelte";

export type SectionSlots = {
	menu(): HTMLElement | undefined;
	headerEnd(): HTMLElement | undefined;
};

export type MountedSectionState =
	| { status: "loading"; version: number; title: string }
	| {
			status: "ready";
			version: number;
			title: string;
			context: SectionContext;
			component: Component<SectionProps>;
	  }
	| { status: "error"; version: number; title: string; message: string };

export type MountedSection = {
	readonly state: MountedSectionState;
	reportRenderError(error: unknown): void;
	dispose(): void;
};

export type { PluginStorage };
