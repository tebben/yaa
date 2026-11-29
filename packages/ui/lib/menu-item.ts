import type { Option } from "./option.ts";

// A choice in a menu, with a line saying more and a short note beside it.
export type MenuItem = Option & {
	description?: string | undefined;
	detail?: string | undefined;
};
