import type { IconSource } from "./icon-source.ts";
import type { Option } from "./option.ts";

// A choice in a menu, with an optional icon, a line saying more and a short
// note beside it.
export type MenuItem = Option & {
	icon?: IconSource | undefined;
	description?: string | undefined;
	detail?: string | undefined;
};
