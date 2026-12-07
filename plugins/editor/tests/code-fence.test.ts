import { describe, expect, it } from "vitest";
import { codeFence } from "../code-fence.ts";

describe("codeFence", () => {
	it("fences code with its language", () => {
		expect(codeFence("const a = 1;", "typescript")).toBe(
			"```typescript\nconst a = 1;\n```",
		);
	});

	it("names no language for plain text, and keeps a final newline once", () => {
		expect(codeFence("hello\n", "plaintext")).toBe("```\nhello\n```");
	});

	it("outlasts the backticks inside", () => {
		expect(codeFence("a ```` b", "markdown")).toBe(
			"`````markdown\na ```` b\n`````",
		);
	});
});
