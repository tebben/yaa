import type { Condition } from "@yaa/contracts/workflow";
import { valueAt } from "./template.ts";

const truthy = (value: unknown) =>
	!(
		value === undefined ||
		value === null ||
		value === false ||
		value === 0 ||
		value === "" ||
		(Array.isArray(value) && value.length === 0)
	);

const compare = (
	value: unknown,
	op: "gt" | "gte" | "lt" | "lte",
	to: string | number | boolean,
) => {
	const left = Number(value);
	const right = Number(to);
	if (Number.isNaN(left) || Number.isNaN(right)) return false;
	if (op === "gt") return left > right;
	if (op === "gte") return left >= right;
	if (op === "lt") return left < right;
	return left <= right;
};

// Whether the condition holds over the run's context. A missing path is
// undefined, which equals nothing and is falsy.
export const holds = (condition: Condition, context: unknown): boolean => {
	if ("all" in condition)
		return condition.all.every((one) => holds(one, context));
	if ("any" in condition)
		return condition.any.some((one) => holds(one, context));
	if ("not" in condition) return !holds(condition.not, context);
	const value = valueAt(context, condition.path);
	switch (condition.op) {
		case "truthy":
			return truthy(value);
		case "falsy":
			return !truthy(value);
		case "eq":
			return value === condition.value;
		case "ne":
			return value !== condition.value;
		case "contains":
			return Array.isArray(value)
				? value.includes(condition.value)
				: typeof value === "string" && value.includes(String(condition.value));
		default:
			return compare(value, condition.op, condition.value);
	}
};

// The paths a condition reads, for validation.
export const conditionPaths = (condition: Condition): string[] => {
	if ("all" in condition) return condition.all.flatMap(conditionPaths);
	if ("any" in condition) return condition.any.flatMap(conditionPaths);
	if ("not" in condition) return conditionPaths(condition.not);
	return [condition.path];
};
