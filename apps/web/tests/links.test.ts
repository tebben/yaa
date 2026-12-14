import { describe, expect, it, vi } from "vitest";
import { createLinkRouter, createSectionLinks } from "../links.ts";

const router = () => {
	const calls = {
		go: vi.fn(),
		goToPanel: vi.fn(),
		openSection: vi.fn(),
		report: vi.fn(),
	};
	const links = createLinkRouter({
		projectOf: (worktree) => (worktree === "w1" ? "p1" : undefined),
		hasProject: (project) => project === "p1",
		...calls,
	});
	return { links, ...calls };
};

describe("the link router", () => {
	it("opens a worktree, on its panel when the link names one", () => {
		const { links, go, goToPanel } = router();
		links.open("worktree/w1");
		links.open("worktree/w1/workflows.run");
		expect(go).toHaveBeenCalledExactlyOnceWith({
			project: "p1",
			worktree: "w1",
		});
		expect(goToPanel).toHaveBeenCalledExactlyOnceWith(
			"p1",
			"w1",
			"workflows.run",
		);
	});

	it("opens a project and hands a section its path", () => {
		const { links, go, openSection } = router();
		links.open("project/p1");
		links.open("section/workflows/run/r1");
		expect(go).toHaveBeenCalledExactlyOnceWith({ project: "p1" });
		expect(openSection).toHaveBeenCalledExactlyOnceWith("workflows", "run/r1");
	});

	it("says so when what a link names is gone, or it names nothing", () => {
		const { links, go, report } = router();
		links.open("worktree/w9");
		links.open("project/p9");
		links.open("nothing/here");
		expect(go).not.toHaveBeenCalled();
		expect(report.mock.calls).toEqual([
			["The link's worktree is gone."],
			["The link's project is gone."],
			["yaa cannot open the link nothing/here."],
		]);
	});
});

describe("section links", () => {
	it("keeps the latest path until the section watches, then hands each at once", () => {
		const links = createSectionLinks();
		links.send("workflows", "run/r1");
		links.send("workflows", "run/r2");
		const heard = vi.fn();
		const watching = links.watch("workflows", heard);
		links.send("workflows", "run/r3");
		watching.dispose();
		links.send("workflows", "run/r4");
		expect(heard.mock.calls).toEqual([["run/r2"], ["run/r3"]]);
	});

	it("keeps the page each mounted section shows until it leaves", () => {
		const links = createSectionLinks();
		expect(links.shown("knowledge")).toBeUndefined();
		links.visit("knowledge", "search");
		links.visit("knowledge", "document/7", true);
		expect(links.shown("knowledge")).toEqual({
			path: "document/7",
			replace: true,
		});
		links.visit("knowledge", "document/7");
		expect(links.shown("knowledge")?.replace).toBe(true);
		links.leave("knowledge");
		expect(links.shown("knowledge")).toBeUndefined();
	});
});
