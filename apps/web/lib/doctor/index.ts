// The environment check: its dialog, opened from the palette and at the
// first start (docs/spec/11-platform-services.md).
export { default as Doctor } from "./Doctor.svelte";
export { createDoctor, type DoctorController } from "./doctor.svelte.ts";
export { doctorCommands } from "./doctor-commands.ts";
export { default as InstallLink } from "./InstallLink.svelte";
export {
	checkingLook,
	optionalLook,
	type StateLook,
	stateLooks,
} from "./state-looks.ts";
