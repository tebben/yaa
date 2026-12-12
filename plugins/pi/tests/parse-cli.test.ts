import { describe, expect, it } from "vitest";
import { parseModelList, parseVersion } from "../cli.ts";

describe("parseVersion", () => {
	it("reads the version pi --version prints", () => {
		expect(parseVersion("1.7.0\n")).toBe("1.7.0");
		expect(parseVersion("1.8.0-beta.1\n")).toBe("1.8.0-beta.1");
		expect(parseVersion("command not found")).toBeUndefined();
	});
});

// As Pi 1.7.0 prints them.
const TABLE = [
	"provider        model                     context  max-out  thinking  images",
	"amazon-bedrock  amazon.nova-micro-v1:0    128K     10K      no        no    ",
	"github-copilot  claude-haiku-4.5          200K     64K      yes       yes   ",
	"github-copilot  gpt-6.1-terra             400K     128K     yes       yes   ",
	"",
].join("\n");

describe("parseModelList", () => {
	it("is signed in to each provider it lists models of", () => {
		expect(parseModelList(TABLE)).toEqual({
			state: "signed-in",
			account: "amazon-bedrock, github-copilot",
		});
	});

	it("is signed out without models", () => {
		expect(
			parseModelList(
				"No models available. Use /login to log into a provider via OAuth or API key. See:\n  /docs/providers.md\n",
			),
		).toEqual({ state: "signed-out" });
		expect(parseModelList(`${TABLE.split("\n")[0]}\n`)).toEqual({
			state: "signed-out",
		});
	});

	it("fails on output it cannot read", () => {
		expect(() => parseModelList("Error: unknown option\n")).toThrow();
	});
});
