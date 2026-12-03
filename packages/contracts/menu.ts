import * as z from "zod";

export const menuWidthRange = { min: 180, max: 480, step: 8 };
export const menuWidth = z
	.number()
	.min(menuWidthRange.min)
	.max(menuWidthRange.max);
