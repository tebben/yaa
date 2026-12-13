import type { UpdateState } from "@yaa/contracts/updates";
import { updateNotice } from "@yaa/web/update-notice";
import { describe, expect, it } from "vitest";

const notice = (
	state: UpdateState,
	{ asked = false, confirming = false } = {},
) => updateNotice({ state, asked, confirming });

describe("updateNotice", () => {
	it("keeps quiet about an automatic check that finds nothing", () => {
		const quiet: UpdateState[] = [
			{ kind: "unavailable" },
			{ kind: "checking" },
			{ kind: "current" },
			{ kind: "failed", reason: "offline" },
		];
		for (const state of quiet) expect(notice(state)).toBeUndefined();
	});

	it("says how a check the user asked for went", () => {
		expect(
			notice({ kind: "failed", reason: "offline" }, { asked: true })?.text,
		).toBe("Update failed: offline");
		expect(notice({ kind: "current" }, { asked: true })?.text).toBe(
			"yaa is up to date",
		);
	});

	it("shows a release as it arrives, asked for or not", () => {
		expect(
			notice({ kind: "downloading", version: "0.2.0", percent: 40 })?.text,
		).toBe("Downloading yaa 0.2.0, 40%");
		expect(notice({ kind: "ready", version: "0.2.0" })?.action?.label).toBe(
			"Restart to update",
		);
		expect(notice({ kind: "available", version: "0.2.0" })).toEqual({
			text: "yaa 0.2.0 is out",
			action: { label: "Download", command: "updates.download" },
		});
	});

	it("asks again before a restart that stops agents", () => {
		expect(
			notice({ kind: "ready", version: "0.2.0" }, { confirming: true })?.action
				?.label,
		).toBe("Restart anyway");
	});
});
