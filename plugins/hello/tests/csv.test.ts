import { describe, expect, it } from "vitest";
import { csvTable } from "../csv.ts";

describe("csvTable", () => {
	it("reads rows as a table block, keeping quoted commas", () => {
		const { blocks } = csvTable(
			'name,city\nAda,"London, UK"\n"Bob ""B""",Paris\n',
		);
		expect(blocks).toEqual([
			{
				type: "table",
				text: ["name | city", "Ada | London, UK", 'Bob "B" | Paris'].join("\n"),
				level: 0,
				page: null,
			},
		]);
	});

	it("gives no blocks for an empty file", () => {
		expect(csvTable("\n").blocks).toEqual([]);
	});
});
