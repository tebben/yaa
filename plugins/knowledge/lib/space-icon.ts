import { Bot, Box, Briefcase, Plug, User } from "@lucide/svelte";
import type { SpaceKind } from "@yaa/contracts/kb";

export const spaceIcon = (kind: SpaceKind) =>
	({ personal: User, work: Briefcase, project: Box, plugin: Plug, bot: Bot })[
		kind
	];
