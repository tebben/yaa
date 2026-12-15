import {
	type NotificationSound,
	notificationSound,
	SOUND_LABELS,
} from "@yaa/contracts/notifications";
import { modelChoice, type SettingSpec } from "@yaa/contracts/settings";

// A setting's value in a few words, as the settings screen's details list
// each layer's: a switch On or Off, a choice by its label, a theme by its
// name, a text by its first line.
export const describeValue = (
	spec: SettingSpec,
	value: unknown,
	themeName: (id: string) => string,
): string => {
	switch (spec.type) {
		case "boolean":
			return value === true ? "On" : "Off";
		case "number":
			return typeof value === "number"
				? `${value}${spec.unit === undefined ? "" : ` ${spec.unit}`}`
				: "";
		case "choice":
			return (
				spec.options.find((option) => option.value === value)?.label ??
				String(value)
			);
		case "theme":
			return typeof value === "string" ? themeName(value) : "";
		case "model": {
			const model = modelChoice.safeParse(value);
			return !model.success
				? "None"
				: "server" in model.data
					? model.data.model
					: `${model.data.provider} · ${model.data.model}`;
		}
		case "sound": {
			const sound = notificationSound.safeParse(value);
			return sound.success
				? SOUND_LABELS[sound.data satisfies NotificationSound]
				: "";
		}
		case "list":
			return Array.isArray(value)
				? value.length === 1
					? "1 item"
					: `${value.length} items`
				: "";
		case "text": {
			if (typeof value !== "string") return "";
			const line = value.trim().split("\n")[0] ?? "";
			return line === "" ? "Empty" : line;
		}
		case "color":
		case "key":
			return typeof value === "string" ? value : "";
	}
};
