import { Box, Briefcase, User } from "@lucide/svelte";
import type { SpaceKind } from "@yaa/contracts/kb";

export const spaceIcon = (kind: SpaceKind) =>
	kind === "personal" ? User : kind === "work" ? Briefcase : Box;
