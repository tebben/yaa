// The environment check (docs/spec/11-platform-services.md, First run and
// environment check): whether yaa has the programs it works with, signed in,
// and whether it runs inside Chromium's sandbox.
import * as z from "zod";

export const doctorGroup = z.enum(["tools", "agents", "connectors", "app"]);

// `ok` needs nothing; `signed-out` and `warning` work but want a step;
// `missing` and `failed` do not work.
export const doctorState = z.enum([
	"ok",
	"signed-out",
	"warning",
	"missing",
	"failed",
]);

export const doctorItem = z.object({
	// `git`, `git.identity`, `sandbox`, `provider.<id>` or `connector.<id>`.
	id: z.string(),
	group: doctorGroup,
	title: z.string(),
	state: doctorState,
	version: z.string().optional(),
	account: z.string().optional(),
	// What was found, in a sentence.
	message: z.string(),
	// A command that fixes it, run in a terminal.
	command: z.string().optional(),
	// A page that says how to install it.
	url: z.string().optional(),
});

export const doctorRequests = {
	// Checks everything anew; takes a few seconds while agents start.
	"doctor.check": {
		params: z.object({}),
		result: z.object({ items: z.array(doctorItem) }),
	},
	// Whether this is the first start of the app with a window, which shows
	// the check; asking marks it as shown.
	"doctor.firstRun": {
		params: z.object({}),
		result: z.object({ firstRun: z.boolean() }),
	},
};

export type DoctorGroup = z.infer<typeof doctorGroup>;
export type DoctorState = z.infer<typeof doctorState>;
export type DoctorItem = z.infer<typeof doctorItem>;
