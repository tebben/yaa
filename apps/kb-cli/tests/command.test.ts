import { parseCommand } from "@yaa/kb-cli/command";
import { describe, expect, it } from "vitest";

describe("parseCommand", () => {
	it("prints help without a command", () => {
		expect(parseCommand([])).toEqual({ kind: "help" });
	});

	it("searches the words given, in the spaces named", () => {
		expect(
			parseCommand([
				"search",
				"deploy",
				"rules",
				"--space",
				"work",
				"--space",
				"project:a",
			]),
		).toEqual({
			kind: "search",
			query: "deploy rules",
			spaces: ["work", "project:a"],
			limit: 8,
			json: false,
		});
	});

	it("adds paths to one space, a folder kept in sync with --watch", () => {
		expect(
			parseCommand(["add", "~/notes", "--space", "work", "--watch"]),
		).toEqual({
			kind: "add",
			paths: ["~/notes"],
			space: "work",
			watch: true,
		});
	});

	it("says what is wrong with a command it cannot run", () => {
		expect(() => parseCommand(["add", "a.pdf"])).toThrow("Name one space");
		expect(() => parseCommand(["get", "two"])).toThrow("whole number");
		expect(() => parseCommand(["search"])).toThrow("Search for what?");
		expect(() => parseCommand(["fetch"])).toThrow('no command "fetch"');
	});

	it("reads a page of a document", () => {
		expect(parseCommand(["get", "12", "--page", "3"])).toEqual({
			kind: "get",
			document: 12,
			page: 3,
		});
	});
});
