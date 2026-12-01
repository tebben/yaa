import type { SectionContext, SectionProps } from "@yaa/plugin-api/ui";
import type { MountedView } from "../mounted-view.ts";

export type SectionSlots = {
	menu(): HTMLElement | undefined;
	headerEnd(): HTMLElement | undefined;
};

export type MountedSection = MountedView<SectionContext, SectionProps>;
