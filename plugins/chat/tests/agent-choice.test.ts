import type { ProviderCheck } from "@yaa/contracts/providers";
import { describe, expect, it } from "vitest";
import {
	directAgent,
	isInstalled,
	rowNote,
	stillChecking,
} from "../agent-choice.ts";

const ready = (provider: string): ProviderCheck => ({
	provider,
	status: { state: "ready", version: "1.0" },
	checking: false,
});
const signedOut = (provider: string): ProviderCheck => ({
	provider,
	status: { state: "signed-out", version: "1.0" },
	checking: false,
});
const missing = (provider: string): ProviderCheck => ({
	provider,
	status: { state: "missing", problem: "not found" },
	checking: false,
});
const unknown = (provider: string): ProviderCheck => ({
	provider,
	checking: true,
});

describe("isInstalled", () => {
	it("lists ready and signed-out agents only", () => {
		expect(isInstalled(ready("a"))).toBe(true);
		expect(isInstalled(signedOut("a"))).toBe(true);
		expect(isInstalled(missing("a"))).toBe(false);
		expect(isInstalled(unknown("a"))).toBe(false);
	});
});

describe("rowNote", () => {
	const plain = { isDefault: false, starting: false };
	it("names the default and the account, or what keeps it from starting", () => {
		expect(
			rowNote(
				{ state: "ready", version: "1.0", account: "Max" },
				{ isDefault: true, starting: false },
			),
		).toBe("Default · Max");
		expect(rowNote({ state: "ready", version: "1.0" }, plain)).toBe("");
		expect(rowNote(signedOut("a").status, plain)).toBe("Signed out");
		expect(
			rowNote(signedOut("a").status, { isDefault: true, starting: true }),
		).toBe("Starting…");
	});
});

describe("stillChecking", () => {
	it("waits on a first check, not on a check of a known one", () => {
		expect(stillChecking({ providers: [ready("a"), unknown("b")] })).toBe(true);
		expect(
			stillChecking({ providers: [{ ...ready("a"), checking: true }] }),
		).toBe(false);
	});
});

describe("directAgent", () => {
	it("starts the project's default when it is ready", () => {
		expect(
			directAgent({
				providers: [ready("a"), ready("b"), unknown("c")],
				defaultAgent: "b",
			}),
		).toBe("b");
	});

	it("asks when the default is not ready, though another is", () => {
		expect(
			directAgent({
				providers: [ready("a"), signedOut("b")],
				defaultAgent: "b",
			}),
		).toBeUndefined();
	});

	it("starts the only ready agent once all are checked", () => {
		expect(
			directAgent({ providers: [ready("a"), signedOut("b"), missing("c")] }),
		).toBe("a");
		expect(
			directAgent({ providers: [ready("a"), unknown("b")] }),
		).toBeUndefined();
	});

	it("asks when more than one agent is ready, or none", () => {
		expect(
			directAgent({ providers: [ready("a"), ready("b")] }),
		).toBeUndefined();
		expect(
			directAgent({ providers: [signedOut("a"), missing("b")] }),
		).toBeUndefined();
	});
});
