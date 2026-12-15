import * as z from "zod";
import { singleKey } from "../../keybindings.ts";
import { notificationSound } from "../../notifications.ts";

// How a setting shows on the settings page (docs/spec/11-platform-services.md).
// Core declares its settings with the builders below; a plugin declares the
// same shapes as JSON in plugin.json, and `settingSchema` turns them into
// the schemas that check settings.json.

const shared = {
	title: z.string().min(1),
	description: z.string().min(1).exactOptional(),
	// A boolean setting that has to be on for this one to apply, such as the
	// switch that turns a custom colour on.
	enabledBy: z.string().min(1).exactOptional(),
	// The most specific layer that may set it: a project, or a worktree too.
	// Left out, it is set for the whole app only, such as key bindings or
	// what runs in the background.
	scope: z.enum(["app", "project", "worktree"]).exactOptional(),
};

const choiceOption = z.strictObject({
	value: z.string(),
	label: z.string().min(1),
});

const hexColor = z
	.string()
	.regex(/^#[0-9a-fA-F]{6}$/, "Expected a colour as #rrggbb");

const booleanSpec = z.strictObject({
	type: z.literal("boolean"),
	default: z.boolean(),
	...shared,
});

const numberSpec = z.strictObject({
	type: z.literal("number"),
	default: z.number(),
	min: z.number(),
	max: z.number(),
	// What a step of the page's buttons adds.
	step: z.number().positive(),
	// Shown after the value, such as px.
	unit: z.string().min(1).exactOptional(),
	...shared,
});

const textSpec = z.strictObject({
	type: z.literal("text"),
	default: z.string(),
	// Shown while the field is empty, such as what an empty value stands for.
	placeholder: z.string().min(1).exactOptional(),
	// Rejects an empty value.
	required: z.boolean().exactOptional(),
	// Set in the mono font, for paths and templates.
	mono: z.boolean().exactOptional(),
	// Shown as a box of several lines, such as a prompt.
	multiline: z.boolean().exactOptional(),
	...shared,
});

const choiceSpec = z.strictObject({
	type: z.literal("choice"),
	default: z.string(),
	options: z.array(choiceOption).min(1),
	...shared,
});

const colorSpec = z.strictObject({
	type: z.literal("color"),
	default: hexColor,
	...shared,
});

// A single key, written as in keybindings.json.
const keySpec = z.strictObject({
	type: z.literal("key"),
	default: singleKey,
	...shared,
});

const listSpec = z.strictObject({
	type: z.literal("list"),
	default: z.array(z.string()),
	placeholder: z.string().min(1).exactOptional(),
	mono: z.boolean().exactOptional(),
	...shared,
});

// One of the sounds the window makes in code; the page plays it beside the
// choice.
const soundSpec = z.strictObject({
	type: z.literal("sound"),
	default: notificationSound,
	...shared,
});

// A model to run a one-shot on: one an agent provider's sessions offer, or
// one a model server lists, by the server's id
// (docs/spec/05-agents-chat.md, Model servers).
export const modelChoice = z.union([
	z.strictObject({ provider: z.string().min(1), model: z.string().min(1) }),
	z.strictObject({ server: z.string().min(1), model: z.string().min(1) }),
]);

export type ModelChoice = z.infer<typeof modelChoice>;
export type AgentModelChoice = Extract<ModelChoice, { provider: string }>;

// One text per choice, the same for equal choices, such as for a select's
// value or a knowledge space's engine.
export const modelChoiceKey = (choice: ModelChoice): string =>
	JSON.stringify(
		"server" in choice
			? ["server", choice.server, choice.model]
			: ["agent", choice.provider, choice.model],
	);

const choiceKey = z.tuple([
	z.enum(["server", "agent"]),
	z.string().min(1),
	z.string().min(1),
]);

// The choice a `modelChoiceKey` stands for; undefined for any other text.
export const modelChoiceOfKey = (key: string): ModelChoice | undefined => {
	let raw: unknown;
	try {
		raw = JSON.parse(key);
	} catch {
		return undefined;
	}
	const parsed = choiceKey.safeParse(raw);
	if (!parsed.success) return undefined;
	const [kind, id, model] = parsed.data;
	return kind === "server" ? { server: id, model } : { provider: id, model };
};

// A theme's id: a built-in one, or one core reads from a themes folder or a
// plugin (docs/spec/01-ui-layout-theming.md). The window shows the base theme
// for an id it does not know.
const themeSpec = z.strictObject({
	type: z.literal("theme"),
	default: z.string().min(1),
	// Offers only the themes of this kind, such as for the light theme.
	kind: z.enum(["dark", "light"]).exactOptional(),
	...shared,
});

// Null until the user picks one.
const modelSpec = z.strictObject({
	type: z.literal("model"),
	default: z.null(),
	...shared,
});

export const settingSpec = z
	.discriminatedUnion("type", [
		booleanSpec,
		numberSpec,
		textSpec,
		choiceSpec,
		colorSpec,
		keySpec,
		listSpec,
		soundSpec,
		themeSpec,
		modelSpec,
	])
	.superRefine((spec, context) => {
		const issue = (path: string, message: string) =>
			context.addIssue({ code: "custom", path: [path], message });
		if (spec.type === "number") {
			if (spec.min > spec.max) issue("min", "Expected min at most max");
			if (spec.default < spec.min || spec.default > spec.max) {
				issue("default", "Expected a default between min and max");
			}
		}
		if (
			spec.type === "choice" &&
			!spec.options.some(({ value }) => value === spec.default)
		) {
			issue("default", "Expected one of the options");
		}
		if (spec.type === "text" && spec.required && spec.default === "") {
			issue("default", "Expected a default for a required setting");
		}
	});

export type SettingSpec = z.infer<typeof settingSpec>;
type Spec<T extends SettingSpec["type"]> = Omit<
	Extract<SettingSpec, { type: T }>,
	"type"
>;

// The spec of each setting that has one, by its schema.
export const settingSpecs = z.registry<SettingSpec>();

export const booleanSetting = (spec: Spec<"boolean">) =>
	z
		.boolean()
		.default(spec.default)
		.register(settingSpecs, { type: "boolean", ...spec });

export const numberSetting = (spec: Spec<"number">) =>
	z
		.number()
		.min(spec.min)
		.max(spec.max)
		.default(spec.default)
		.register(settingSpecs, { type: "number", ...spec });

export const textSetting = (spec: Spec<"text">) =>
	(spec.required ? z.string().min(1) : z.string())
		.default(spec.default)
		.register(settingSpecs, { type: "text", ...spec });

export const choiceSetting = <const V extends string>(
	spec: Omit<Spec<"choice">, "default" | "options"> & {
		default: NoInfer<V>;
		options: readonly { value: V; label: string }[];
	},
) =>
	z
		.enum(spec.options.map(({ value }) => value))
		.default(spec.default)
		.register(settingSpecs, {
			type: "choice",
			...spec,
			options: [...spec.options],
		});

export const colorSetting = (spec: Spec<"color">) =>
	hexColor
		.default(spec.default)
		.register(settingSpecs, { type: "color", ...spec });

export const keySetting = (spec: Spec<"key">) =>
	singleKey
		.default(spec.default)
		.register(settingSpecs, { type: "key", ...spec });

export const listSetting = (spec: Spec<"list">) =>
	z
		.array(z.string())
		.default(spec.default)
		.register(settingSpecs, { type: "list", ...spec });

export const soundSetting = (spec: Spec<"sound">) =>
	notificationSound
		.default(spec.default)
		.register(settingSpecs, { type: "sound", ...spec });

export const themeSetting = (spec: Spec<"theme">) =>
	z
		.string()
		.min(1)
		.default(spec.default)
		.register(settingSpecs, { type: "theme", ...spec });

export const modelSetting = (spec: Omit<Spec<"model">, "default">) =>
	modelChoice
		.nullable()
		.default(null)
		.register(settingSpecs, { type: "model", default: null, ...spec });

// The schema of a setting a plugin declares.
export const settingSchema = (spec: SettingSpec) => {
	switch (spec.type) {
		case "boolean":
			return booleanSetting(spec);
		case "number":
			return numberSetting(spec);
		case "text":
			return textSetting(spec);
		case "choice":
			return choiceSetting(spec);
		case "color":
			return colorSetting(spec);
		case "key":
			return keySetting(spec);
		case "list":
			return listSetting(spec);
		case "sound":
			return soundSetting(spec);
		case "theme":
			return themeSetting(spec);
		case "model":
			return modelSetting(spec);
	}
};

// The layers settings live in, broadest first.
export type SettingScope = "app" | "project" | "worktree";

const DEPTH: Readonly<Record<SettingScope, number>> = {
	app: 0,
	project: 1,
	worktree: 2,
};

// Whether a setting may be set in a layer: every setting in the app's, and
// in a project's or a worktree's only as far down as its spec's `scope`.
export const scopeAllows = (
	spec: Pick<SettingSpec, "scope"> | undefined,
	layer: SettingScope,
) => DEPTH[layer] <= DEPTH[spec?.scope ?? "app"];
