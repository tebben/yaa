<script lang="ts">
import { singleKey } from "@yaa/contracts/keybindings";
import type { NotificationSound } from "@yaa/contracts/notifications";
import type { SettingSpec } from "@yaa/contracts/settings";
import {
	ColorField,
	NumberField,
	Segmented,
	Select,
	Switch,
	TextArea,
	TextField,
} from "@yaa/ui";
import type { AgentsController } from "./agents.svelte.ts";
import ListControl from "./ListControl.svelte";
import ModelControl from "./ModelControl.svelte";
import SoundControl from "./SoundControl.svelte";
import ThemeCards from "./ThemeCards.svelte";
import type { ThemesController } from "./themes.svelte.ts";

// The control for a setting's type. A choice of up to three options shows
// them side by side; more go in a list.
let {
	agents,
	themes,
	spec,
	value,
	disabled,
	onchange,
	onpreview,
	onendpreview,
	play,
}: {
	// The agents a model setting picks from.
	agents: AgentsController;
	// The themes a theme setting picks from.
	themes: ThemesController;
	// Plays a sound setting's choice.
	play: (sound: NotificationSound) => void;
	spec: SettingSpec;
	value: unknown;
	disabled: boolean;
	onchange: (value: unknown) => void;
	// A value shown before it is chosen, such as a colour being picked, and
	// the end of showing it.
	onpreview: (value: unknown) => void;
	onendpreview: () => void;
} = $props();

const text = (fallback: string) =>
	typeof value === "string" ? value : fallback;
</script>

{#if spec.type === "boolean"}
	<Switch checked={value === true} label={spec.title} {disabled} {onchange} />
{:else if spec.type === "number"}
	<NumberField
		value={typeof value === "number" ? value : spec.default}
		min={spec.min}
		max={spec.max}
		step={spec.step}
		unit={spec.unit}
		label={spec.title}
		{disabled}
		{onchange}
	/>
{:else if spec.type === "choice" && spec.options.length <= 3}
	<Segmented
		value={text(spec.default)}
		options={spec.options}
		label={spec.title}
		{disabled}
		{onchange}
	/>
{:else if spec.type === "choice"}
	<div class="w-field">
		<Select
			value={text(spec.default)}
			options={spec.options}
			label={spec.title}
			{disabled}
			{onchange}
		/>
	</div>
{:else if spec.type === "theme"}
	<ThemeCards
		{themes}
		kind={spec.kind}
		value={text(spec.default)}
		label={spec.title}
		{disabled}
		{onchange}
		onpreview={(id) => (id === undefined ? onendpreview() : onpreview(id))}
	/>
{:else if spec.type === "color"}
	<ColorField
		value={text(spec.default)}
		label={spec.title}
		{disabled}
		oninput={onpreview}
		{onchange}
	/>
{:else if spec.type === "model"}
	<ModelControl {agents} {value} label={spec.title} {disabled} {onchange} />
{:else if spec.type === "sound"}
	<SoundControl
		value={text(spec.default)}
		label={spec.title}
		{disabled}
		{onchange}
		{play}
	/>
{:else if spec.type === "text" && spec.multiline}
	<div class={[spec.mono && "font-mono"]}>
		<TextArea
			value={text(spec.default)}
			placeholder={spec.placeholder}
			aria-label={spec.title}
			{disabled}
			onchange={(event) => {
				const typed = event.currentTarget.value;
				if (spec.required && typed.trim() === "") {
					event.currentTarget.value = text(spec.default);
					return;
				}
				onchange(typed);
			}}
		/>
	</div>
{:else if spec.type === "text"}
	<div class={["w-field", spec.mono && "font-mono text-sm"]}>
		<TextField
			value={text(spec.default)}
			placeholder={spec.placeholder}
			aria-label={spec.title}
			{disabled}
			onchange={(event) => {
				const typed = event.currentTarget.value;
				// A required setting cannot be emptied; the field shows it again.
				if (spec.required && typed.trim() === "") {
					event.currentTarget.value = text(spec.default);
					return;
				}
				onchange(typed);
			}}
		/>
	</div>
{:else if spec.type === "key"}
	<div class="w-field font-mono text-sm">
		<TextField
			value={text(spec.default)}
			aria-label={spec.title}
			{disabled}
			onchange={(event) => {
				const typed = event.currentTarget.value.trim();
				// Not a key, such as an empty field: it shows the one in use again.
				if (!singleKey.safeParse(typed).success) {
					event.currentTarget.value = text(spec.default);
					return;
				}
				onchange(typed);
			}}
		/>
	</div>
{:else}
	<ListControl
		items={Array.isArray(value)
			? value.filter((item) => typeof item === "string")
			: spec.default}
		placeholder={spec.placeholder}
		mono={spec.mono ?? false}
		label={spec.title}
		{disabled}
		{onchange}
	/>
{/if}
