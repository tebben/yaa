import Circle from "@lucide/svelte/icons/circle";
import CircleAlert from "@lucide/svelte/icons/circle-alert";
import CircleCheck from "@lucide/svelte/icons/circle-check";
import CircleX from "@lucide/svelte/icons/circle-x";
import LoaderCircle from "@lucide/svelte/icons/loader-circle";
import type { DoctorState } from "@yaa/contracts/doctor";
import type { IconSource } from "@yaa/ui";

// How a checked thing's state shows: a glyph and a word in its tone, so
// colour is never the only sign. The environment check and the Agents page
// share them.
export type StateLook = {
	label: string;
	icon: IconSource;
	tone: string;
	// The glyph turns, as the Running arc does.
	spin?: boolean;
};

export const stateLooks: Record<DoctorState, StateLook> = {
	ok: { label: "Ready", icon: CircleCheck, tone: "text-state-done" },
	"signed-out": {
		label: "Signed out",
		icon: CircleAlert,
		tone: "text-state-attention",
	},
	warning: {
		label: "Needs a step",
		icon: CircleAlert,
		tone: "text-state-attention",
	},
	missing: { label: "Not installed", icon: CircleX, tone: "text-state-error" },
	failed: { label: "Not working", icon: CircleX, tone: "text-state-error" },
};

// An agent or connector that is not installed while another of its kind is
// ready: yaa works without it.
export const optionalLook: StateLook = {
	label: "Not installed",
	icon: Circle,
	tone: "text-text-muted",
};

// While nothing has been found yet.
export const checkingLook: StateLook = {
	label: "Checking",
	icon: LoaderCircle,
	tone: "text-state-running",
	spin: true,
};
