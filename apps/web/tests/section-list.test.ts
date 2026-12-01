import { describe, expect, it } from "vitest";
import {
	adjacentSection,
	fallbackSection,
	type ListedSection,
	orderedSections,
	resolveActiveSection,
} from "../section-list.ts";

const section = (
	id: string,
	placement: "top" | "bottom" = "top",
	kind: "builtin" | "plugin" = "plugin",
): ListedSection => ({
	id,
	title: id,
	placement,
	hasMenu: true,
	kind,
});

const projects = section("projects", "top", "builtin");
const settings = section("settings", "bottom", "builtin");
const notes = section("notes", "top", "plugin");
const logs = section("logs", "bottom", "plugin");

describe("orderedSections", () => {
	it("places Projects first, top plugins, bottom plugins, then Settings", () => {
		const ordered = orderedSections([projects], [notes, logs], [settings]);
		expect(ordered.top.map(({ id }) => id)).toEqual(["projects", "notes"]);
		expect(ordered.bottom.map(({ id }) => id)).toEqual(["logs", "settings"]);
		expect(ordered.all.map(({ id }) => id)).toEqual([
			"projects",
			"notes",
			"logs",
			"settings",
		]);
	});
});

describe("adjacentSection", () => {
	it("wraps forward and backward around the rail", () => {
		const all = [projects, notes, settings];
		expect(adjacentSection(all, "projects", 1)).toBe("notes");
		expect(adjacentSection(all, "settings", 1)).toBe("projects");
		expect(adjacentSection(all, "projects", -1)).toBe("settings");
	});
});

describe("fallbackSection and resolveActiveSection", () => {
	it("returns to the previous section when still available, else Projects", () => {
		const all = [projects, notes, settings];
		expect(fallbackSection(all, "settings", "notes")).toBe("notes");
		expect(fallbackSection(all, "settings", "removed")).toBe("projects");
		expect(fallbackSection(all, "projects", "projects")).toBe("projects");
	});

	it("falls back to Projects when the active plugin section is removed", () => {
		const all = [projects, settings];
		expect(resolveActiveSection(all, "notes")).toBe("projects");
		expect(resolveActiveSection(all, "settings")).toBe("settings");
	});
});
