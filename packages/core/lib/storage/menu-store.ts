import type { DatabaseSync } from "node:sqlite";
import { menuWidth } from "@yaa/contracts/menu";
import * as z from "zod";

export type MenuStore = {
	getWidth(): number | undefined;
	saveWidth(width: number): void;
};

const row = z.object({ value: z.string() });

export const createMenuStore = (db: DatabaseSync): MenuStore => {
	const select = db.prepare(
		"SELECT value FROM app_state WHERE key = 'menuWidth'",
	);
	const upsert = db.prepare(
		`INSERT INTO app_state (key, value) VALUES ('menuWidth', ?)
		ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
	);
	return {
		getWidth() {
			const found = select.get();
			return found === undefined
				? undefined
				: menuWidth.parse(JSON.parse(row.parse(found).value));
		},
		saveWidth(width) {
			upsert.run(JSON.stringify(menuWidth.parse(width)));
		},
	};
};
