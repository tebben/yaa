import { describe, expect, it } from "vitest";
import { planMove } from "../dock.ts";

const grid = { left: 0, top: 0, right: 1000, bottom: 800 };
const group = (
	kinds: string[],
	left: number,
	top: number,
	right: number,
	bottom: number,
) => ({ kinds, box: { left, top, right, bottom } });

// Files | Editor over Terminal | Chat
const files = group(["files"], 0, 0, 200, 800);
const editor = group(["editor"], 200, 0, 700, 500);
const terminal = group(["terminal"], 200, 500, 700, 800);
const chat = group(["chat"], 700, 0, 1000, 800);
const others = [files, editor, chat];

describe("planMove", () => {
	it("goes past the group beside it, to its far side", () => {
		expect(planMove(terminal, others, grid, "left", false)).toEqual({
			how: "beside",
			target: 0,
			side: "left",
		});
		expect(planMove(terminal, others, grid, "up", false)).toEqual({
			how: "beside",
			target: 1,
			side: "top",
		});
	});

	it("goes to the edge of the grid when nothing is beside it", () => {
		expect(planMove(terminal, others, grid, "down", false)).toEqual({
			how: "edge",
			side: "bottom",
		});
	});

	it("stays when it already spans that edge of the grid", () => {
		expect(
			planMove(files, [editor, terminal, chat], grid, "left", false),
		).toBeUndefined();
		expect(
			planMove(chat, [files, editor, terminal], grid, "right", false),
		).toBeUndefined();
	});

	it("leaves its tabs for a group of its own on that side", () => {
		const tabs = group(["editor", "git"], 200, 0, 700, 500);
		expect(planMove(tabs, [files, chat], grid, "right", false)).toEqual({
			how: "split",
			side: "right",
		});
	});

	it("joins the group beside it as a tab, if there is one", () => {
		expect(planMove(terminal, others, grid, "up", true)).toEqual({
			how: "tab",
			target: 1,
		});
		expect(planMove(terminal, others, grid, "down", true)).toBeUndefined();
	});
});
