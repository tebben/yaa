import { type NumberRange, stepNumber } from "./step-number.ts";

export const clampSize = (value: number, range: NumberRange) =>
	stepNumber(value, 0, range);

export const resizeKey = (
	key: string,
	value: number,
	defaultValue: number,
	range: NumberRange,
): number | undefined => {
	switch (key) {
		case "ArrowLeft":
			return clampSize(value - range.step, range);
		case "ArrowRight":
			return clampSize(value + range.step, range);
		case "Home":
			return range.min;
		case "End":
			return range.max;
		case "Enter":
			return clampSize(defaultValue, range);
		default:
			return undefined;
	}
};
