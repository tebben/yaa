import * as z from "zod";

// How far a worktree's agents go without asking
// (docs/spec/11-platform-services.md): ask for everything (Manual), ask for
// risky actions (Auto), or ask for nothing (Bypass).
export const permissionMode = z.enum(["ask", "risky", "allow"]);

export type PermissionMode = z.infer<typeof permissionMode>;

export const PERMISSION_MODE_LABELS: Record<PermissionMode, string> = {
	ask: "Manual",
	risky: "Auto",
	allow: "Bypass",
};

export const CLIENT_BYPASS_VALUE = "bypass";

// How a provider applies the modes: the config option that carries them
// and, for each mode, the option's values that mean it, the best first, as
// an agent may offer only some of them. `names` are shorter names for
// values of the option, shown in place of the agent's own. When `clientBypass`
// is true and the agent offers no native `allow` value, core adds a `Bypass`
// choice to `option` and auto-approves permission requests while it is active.
export const permissionModeMapping = z.strictObject({
	option: z.string().min(1),
	values: z.strictObject({
		ask: z.array(z.string()).min(1).exactOptional(),
		risky: z.array(z.string()).min(1).exactOptional(),
		allow: z.array(z.string()).min(1).exactOptional(),
	}),
	names: z.record(z.string(), z.string().min(1)).exactOptional(),
	clientBypass: z.boolean().exactOptional(),
});

export type PermissionModeMapping = z.infer<typeof permissionModeMapping>;

// The option under the names the provider's mapping gives its values; every
// other option as the agent names it.
export const withShortNames = <
	Option extends {
		id: string;
		choices?: readonly { value: string; label: string }[] | undefined;
	},
>(
	mapping: PermissionModeMapping | undefined,
	option: Option,
): Option =>
	mapping?.option !== option.id || option.choices === undefined
		? option
		: {
				...option,
				choices: option.choices.map((choice) => ({
					...choice,
					label: mapping.names?.[choice.value] ?? choice.label,
				})),
			};

// A session config option as far as the modes need it.
type ConfigOption = {
	id: string;
	value: string | boolean;
	choices?: readonly { value: string }[] | undefined;
};

// The options as an earlier run of the agent left them: their choices still
// say what it offers, but their values say nothing of a fresh process, which
// may have reset them. Applying a mode to these always sets it.
export const withUnknownValues = <Option extends ConfigOption>(
	options: readonly Option[],
): Option[] => options.map((option) => ({ ...option, value: "" }));

const mapped = (
	mapping: PermissionModeMapping,
	options: readonly ConfigOption[],
) => options.find(({ id }) => id === mapping.option);

const valuesFor = (
	mapping: PermissionModeMapping,
	mode: PermissionMode,
): readonly string[] => {
	const listed = mapping.values[mode] ?? [];
	return mode === "allow" && mapping.clientBypass
		? [...listed, CLIENT_BYPASS_VALUE]
		: listed;
};

// What applying the mode takes: nothing when the option has one of its
// values already, else the first of them the agent offers. `missing` when it
// offers none.
export const applyPermissionMode = (
	mapping: PermissionModeMapping,
	mode: PermissionMode,
	options: readonly ConfigOption[],
):
	| { action: "keep" }
	| { action: "set"; value: string }
	| { action: "missing" } => {
	const option = mapped(mapping, options);
	const wanted = valuesFor(mapping, mode);
	if (typeof option?.value === "string" && wanted.includes(option.value)) {
		return { action: "keep" };
	}
	const offered = new Set(option?.choices?.map(({ value }) => value));
	const value = wanted.find((candidate) => offered.has(candidate));
	return value === undefined ? { action: "missing" } : { action: "set", value };
};

// The mode a pick of `value` in the option `id` stands for: one that applying
// gives that value again. None for another option, a value with no mode, such
// as planning, or a value applying would pass over for a better one.
export const pickedPermissionMode = (
	mapping: PermissionModeMapping,
	{ id, value }: { id: string; value: string },
	options: readonly ConfigOption[],
): PermissionMode | undefined => {
	if (id !== mapping.option) return undefined;
	const offered = new Set(
		mapped(mapping, options)?.choices?.map((choice) => choice.value),
	);
	return permissionMode.options.find(
		(mode) =>
			valuesFor(mapping, mode).find((candidate) => offered.has(candidate)) ===
			value,
	);
};

// The mode the agent's current value of the option means, if any: an agent
// may be in a mode of its own, such as planning.
export const currentPermissionMode = (
	mapping: PermissionModeMapping,
	options: readonly ConfigOption[],
): PermissionMode | undefined => {
	const value = mapped(mapping, options)?.value;
	if (typeof value !== "string") return undefined;
	return permissionMode.options.find((mode) =>
		valuesFor(mapping, mode).includes(value),
	);
};
