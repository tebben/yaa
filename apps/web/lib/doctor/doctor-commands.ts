import Stethoscope from "@lucide/svelte/icons/stethoscope";
import type { Command } from "../commands/index.ts";
import type { DoctorController } from "./doctor.svelte.ts";

// The palette's way to the environment check.
export const doctorCommands = (doctor: DoctorController): Command[] => [
	{
		id: "doctor.open",
		title: "Check environment",
		category: "App",
		icon: Stethoscope,
		run: doctor.show,
	},
];
