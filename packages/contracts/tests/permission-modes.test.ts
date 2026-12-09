import { describe, expect, it } from "vitest";
import copilot from "../../../plugins/copilot/plugin.json" with {
	type: "json",
};
import {
	applyPermissionMode,
	currentPermissionMode,
	pickedPermissionMode,
	withShortNames,
	withUnknownValues,
} from "../permission-modes.ts";
import { pluginManifest } from "../plugin-manifest.ts";

const mapping = {
	option: "mode",
	values: {
		ask: ["default"],
		risky: ["auto", "acceptEdits"],
		allow: ["bypassPermissions"],
	},
};

const modeOption = (value: string, offered: string[]) => ({
	id: "mode",
	value,
	choices: offered.map((choice) => ({ value: choice })),
});

const model = { id: "model", value: "opus" };

describe("pickedPermissionMode", () => {
	const all = ["default", "acceptEdits", "plan", "auto", "bypassPermissions"];
	const picked = (value: string, offered = all, id = "mode") =>
		pickedPermissionMode(mapping, { id, value }, [
			modeOption("default", offered),
		]);

	it("is the mode that gives the picked value again", () => {
		expect(picked("default")).toBe("ask");
		expect(picked("auto")).toBe("risky");
		expect(picked("bypassPermissions")).toBe("allow");
		expect(picked("acceptEdits", ["default", "acceptEdits"])).toBe("risky");
	});

	it("is none for a pick that applying a mode would not give back", () => {
		expect(picked("plan")).toBeUndefined();
		expect(picked("acceptEdits")).toBeUndefined();
		expect(picked("default", all, "model")).toBeUndefined();
	});
});

describe("applyPermissionMode", () => {
	it("sets the first value the agent offers", () => {
		const all = ["default", "acceptEdits", "plan", "auto", "bypassPermissions"];
		expect(
			applyPermissionMode(mapping, "risky", [
				model,
				modeOption("default", all),
			]),
		).toEqual({ action: "set", value: "auto" });
		expect(
			applyPermissionMode(mapping, "risky", [
				modeOption("default", ["default", "acceptEdits", "plan"]),
			]),
		).toEqual({ action: "set", value: "acceptEdits" });
	});

	it("keeps a value that already means the mode", () => {
		expect(
			applyPermissionMode(mapping, "risky", [
				modeOption("acceptEdits", ["default", "acceptEdits", "auto"]),
			]),
		).toEqual({ action: "keep" });
	});

	it("leaves the mode the agent cannot take as missing", () => {
		expect(
			applyPermissionMode(mapping, "allow", [
				modeOption("default", ["default", "plan"]),
			]),
		).toEqual({ action: "missing" });
		expect(
			applyPermissionMode(
				{ option: "mode", values: { ask: ["default"] } },
				"allow",
				[modeOption("default", ["default", "plan"])],
			),
		).toEqual({ action: "missing" });
		expect(applyPermissionMode(mapping, "ask", [model])).toEqual({
			action: "missing",
		});
	});
});

describe("withUnknownValues", () => {
	it("has a mode applied again though the options already read it", () => {
		const stale = [modeOption("auto", ["default", "auto"])];
		expect(applyPermissionMode(mapping, "risky", stale)).toEqual({
			action: "keep",
		});
		expect(
			applyPermissionMode(mapping, "risky", withUnknownValues(stale)),
		).toEqual({ action: "set", value: "auto" });
	});

	it("sets the client bypass of an agent whose options were left at it", () => {
		const bypassing = { ...mapping, clientBypass: true };
		const stale = [modeOption("bypass", ["default", "bypass"])];
		expect(
			applyPermissionMode(bypassing, "allow", withUnknownValues(stale)),
		).toEqual({ action: "set", value: "bypass" });
	});
});

describe("the Copilot provider", () => {
	const copilotMapping =
		pluginManifest.parse(copilot).contributes.providers?.[0]?.permissionModes;
	const allowAll = (value: string) => ({
		id: "allow_all",
		value,
		choices: ["off", "auto", "on"].map((choice) => ({ value: choice })),
	});

	it("maps its allow_all option to the three modes", () => {
		expect(copilotMapping).toBeDefined();
		if (copilotMapping === undefined) return;
		expect(
			applyPermissionMode(copilotMapping, "allow", [allowAll("off")]),
		).toEqual({ action: "set", value: "on" });
		expect(
			pickedPermissionMode(copilotMapping, { id: "allow_all", value: "auto" }, [
				allowAll("off"),
			]),
		).toBe("risky");
		expect(currentPermissionMode(copilotMapping, [allowAll("off")])).toBe(
			"ask",
		);
	});
});

describe("withShortNames", () => {
	const named = { ...mapping, names: { bypassPermissions: "Bypass" } };
	const option = {
		id: "mode",
		choices: [
			{ value: "default", label: "Manual" },
			{ value: "bypassPermissions", label: "Bypass permissions" },
		],
	};

	it("renames the values the mapping names, in its option only", () => {
		expect(
			withShortNames(named, option).choices?.map(({ label }) => label),
		).toEqual(["Manual", "Bypass"]);
		const other = { ...option, id: "model" };
		expect(withShortNames(named, other)).toBe(other);
		expect(withShortNames(undefined, option)).toBe(option);
	});
});

describe("currentPermissionMode", () => {
	it("reads the mode the agent's value means", () => {
		expect(
			currentPermissionMode(mapping, [modeOption("acceptEdits", [])]),
		).toBe("risky");
		expect(
			currentPermissionMode(mapping, [modeOption("bypassPermissions", [])]),
		).toBe("allow");
	});

	it("has none for a mode of the agent's own or no option", () => {
		expect(currentPermissionMode(mapping, [modeOption("plan", [])])).toBe(
			undefined,
		);
		expect(currentPermissionMode(mapping, [model])).toBe(undefined);
	});

	it("selects and reads clientBypass for allow", () => {
		const client = {
			option: "mode",
			values: { ask: ["default"], risky: ["auto"] },
			clientBypass: true,
		};
		expect(
			applyPermissionMode(client, "allow", [
				modeOption("default", ["default", "auto", "bypass"]),
			]),
		).toEqual({ action: "set", value: "bypass" });
		expect(currentPermissionMode(client, [modeOption("bypass", [])])).toBe(
			"allow",
		);
	});
});
