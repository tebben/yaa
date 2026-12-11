import { loadHighlighter } from "@yaa/syntax/highlighter";
import { describe, expect, it } from "vitest";
import { closing, languageOf } from "../languages.ts";

describe("languageOf", () => {
	it("tells a file's language from its name or what follows its last dot", () => {
		expect(languageOf("src/lib/a.test.ts")?.id).toBe("typescript");
		expect(languageOf("App.SVELTE")?.id).toBe("svelte");
		expect(languageOf("docker/Dockerfile")?.id).toBe("dockerfile");
		expect(languageOf(".env.local")?.id).toBe("dotenv");
		expect(languageOf("tsconfig.json")?.id).toBe("jsonc");
		expect(languageOf("package.json")?.id).toBe("json");
		expect(languageOf("notes.txt")).toBeUndefined();
		expect(languageOf("LICENSE")).toBeUndefined();
	});

	it("names only grammars the app has", async () => {
		const loaded = (await loadHighlighter()).getLoadedLanguages();
		const paths = ["a.rs", "a.py", "a.tf", "a.svg", "Makefile", "a.kt", "a.h"];
		for (const path of paths) {
			expect(loaded, path).toContain(languageOf(path)?.id);
		}
	});

	it("knows how a language writes comments and what it closes", () => {
		expect(languageOf("a.py")).toMatchObject({ line: "#" });
		expect(languageOf("a.html")?.block).toEqual(["<!--", "-->"]);
		expect(closing(languageOf("a.ts"))).toContain("`");
		expect(closing(undefined)).toEqual(["(", "[", "{", "'", '"']);
	});
});
