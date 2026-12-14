import {
	BookOpen,
	Bot,
	Box,
	Briefcase,
	Building2,
	ChefHat,
	FlaskConical,
	Folder,
	GraduationCap,
	HeartPulse,
	House,
	Plane,
	Plug,
	User,
	Wallet,
} from "@lucide/svelte";
import type { Space, SpaceIcon } from "@yaa/contracts/kb";

// The icons a user's space may pick, by their names in the contract.
export const SPACE_ICONS = {
	folder: Folder,
	user: User,
	briefcase: Briefcase,
	"building-2": Building2,
	"book-open": BookOpen,
	house: House,
	"heart-pulse": HeartPulse,
	"graduation-cap": GraduationCap,
	wallet: Wallet,
	"chef-hat": ChefHat,
	"flask-conical": FlaskConical,
	plane: Plane,
} satisfies Record<SpaceIcon, unknown>;

// A space's icon: the one a user's space picked, else its kind's.
export const spaceIcon = ({ kind, icon }: Pick<Space, "kind" | "icon">) =>
	icon !== null
		? SPACE_ICONS[icon]
		: { user: Folder, project: Box, plugin: Plug, bot: Bot }[kind];
