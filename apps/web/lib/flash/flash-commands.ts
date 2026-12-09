import Zap from "@lucide/svelte/icons/zap";
import type { Command } from "../commands/index.ts";
import type { FlashController } from "./flash.svelte.ts";

// Open flash's own keys; every other key types or picks a label.
const inFlash = () => "flash" as const;

export const flashCommands = (flash: FlashController): Command[] => [
	{
		id: "flash.open",
		title: "Flash jump",
		category: "View",
		icon: Zap,
		run: flash.show,
	},
	{ id: "flash.close", layer: inFlash, run: flash.close },
	{ id: "flash.back", layer: inFlash, run: flash.back },
	{ id: "flash.jumpNearest", layer: inFlash, run: flash.jumpNearest },
];
