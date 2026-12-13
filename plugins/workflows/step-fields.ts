import {
	type WorkflowDefinition,
	type WorkflowStep,
	workflowStep,
} from "@yaa/contracts/workflow";
import * as z from "zod";
import type { StepType } from "./editing.ts";

// The settings form of a step (docs/spec/10-workflows.md, The editor), read
// from the step's schema in `contracts`, so a setting added there shows up
// here: text for templates, a name for settings that name an input or a
// step, numbers, switches and choices; anything else, such as a condition,
// as JSON.

export type FieldKind =
	| { kind: "text"; long: boolean }
	| { kind: "name"; options: readonly string[] }
	| { kind: "number" }
	| { kind: "boolean" }
	| { kind: "choice"; options: readonly string[] }
	| { kind: "json" };

export type SettingsField = FieldKind & {
	key: string;
	// May be left out.
	optional: boolean;
};

// Templates long enough for a box of several lines.
const LONG = new Set([
	"prompt",
	"body",
	"description",
	"text",
	"command",
	"focus",
]);

type Schema = z.core.SomeType;

const unwrap = (schema: Schema): { inner: Schema; optional: boolean } => {
	if (schema instanceof z.ZodOptional || schema instanceof z.ZodDefault) {
		return { inner: unwrap(schema.unwrap()).inner, optional: true };
	}
	return { inner: schema, optional: false };
};

const settingsShape = (type: StepType): Readonly<Record<string, Schema>> => {
	const option = workflowStep.options.find(
		(one) => one.shape.type.value === type,
	);
	return option === undefined ? {} : option.shape.with.shape;
};

// The inputs or steps a name setting may name.
const namesFor = (
	definition: WorkflowDefinition,
	type: StepType,
	key: string,
): readonly string[] => {
	const inputs = (kinds: readonly string[]) =>
		Object.entries(definition.inputs)
			.filter(([, input]) => kinds.includes(input.type))
			.map(([id]) => id);
	if (key === "agent") return inputs(["agent"]);
	if (key === "from") return inputs(["issue", "change", "worktree"]);
	if ((type === "repeat" || type === "forEach") && key === "body")
		return Object.keys(definition.steps);
	return [];
};

const kindOf = (
	definition: WorkflowDefinition,
	type: StepType,
	key: string,
	schema: Schema,
): FieldKind => {
	if (schema instanceof z.ZodString) {
		// A name takes no spaces, where a template takes any text.
		return schema.safeParse("a b").success
			? { kind: "text", long: LONG.has(key) }
			: { kind: "name", options: namesFor(definition, type, key) };
	}
	if (schema instanceof z.ZodNumber) return { kind: "number" };
	if (schema instanceof z.ZodBoolean) return { kind: "boolean" };
	if (schema instanceof z.ZodEnum) {
		return { kind: "choice", options: schema.options.map(String) };
	}
	return { kind: "json" };
};

export const settingsFields = (
	definition: WorkflowDefinition,
	type: StepType,
): SettingsField[] =>
	Object.entries(settingsShape(type)).map(([key, schema]) => {
		const { inner, optional } = unwrap(schema);
		return {
			key,
			optional,
			...kindOf(definition, type, key, inner),
		};
	});

// A setting's value as the step holds it.
export const settingOf = (step: WorkflowStep, key: string): unknown =>
	Object.entries(step.with).find(([name]) => name === key)?.[1];

// The step with one setting changed, as the schema reads it, or what is
// wrong with the value. An empty optional setting is left out.
export const withSetting = (
	step: WorkflowStep,
	field: SettingsField,
	value: unknown,
): WorkflowStep | { problem: string } => {
	const settings: Record<string, unknown> = { ...step.with };
	if (field.optional && (value === "" || value === undefined)) {
		delete settings[field.key];
	} else {
		settings[field.key] = value;
	}
	const parsed = workflowStep.safeParse({ ...step, with: settings });
	if (parsed.success) return parsed.data;
	return {
		problem:
			parsed.error.issues[0]?.message ?? `${field.key} does not fit its type`,
	};
};

// A JSON setting as typed: the value, or why it is not JSON.
export const parseJsonSetting = (
	text: string,
): { value: unknown } | { problem: string } => {
	if (text.trim() === "") return { value: undefined };
	try {
		return { value: JSON.parse(text) };
	} catch {
		return { problem: "This is not valid JSON" };
	}
};

// A whole step typed as JSON, as Edit and continue takes it: the step, or
// why it is not one.
export const parseStepJson = (
	text: string,
): { step: WorkflowStep } | { problem: string } => {
	const parsed = parseJsonSetting(text);
	if ("problem" in parsed) return parsed;
	const step = workflowStep.safeParse(parsed.value);
	return step.success
		? { step: step.data }
		: { problem: step.error.issues[0]?.message ?? "This is not a step" };
};
