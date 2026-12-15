import type { DatabaseSync } from "node:sqlite";
import type { EngineDefaults } from "@yaa/contracts/kb";
import * as z from "zod";

const row = z.object({ purpose: z.enum(["ocr", "text"]), engine: z.string() });

// What a space's "default" stands for, per purpose; the built-in model of
// that purpose where none is picked (docs/spec/16-knowledge-base.md, Model
// runtime).
export const createEngineDefaults = (db: DatabaseSync) => ({
	read(): EngineDefaults {
		const picked: EngineDefaults = { ocr: null, text: null };
		for (const found of db
			.prepare("SELECT purpose, engine FROM engine_defaults")
			.all()) {
			const { purpose, engine } = row.parse(found);
			picked[purpose] = engine;
		}
		return picked;
	},
	set(purpose: keyof EngineDefaults, engine: string | null) {
		if (engine === null) {
			db.prepare("DELETE FROM engine_defaults WHERE purpose = ?").run(purpose);
			return;
		}
		db.prepare(
			`INSERT INTO engine_defaults (purpose, engine) VALUES (?, ?)
			ON CONFLICT (purpose) DO UPDATE SET engine = excluded.engine`,
		).run(purpose, engine);
	},
});
