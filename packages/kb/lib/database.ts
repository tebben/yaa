import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { migrate } from "@yaa/core/storage";
import { migrations } from "./migrations.ts";

// Opens a KB's database, `kb.db` in its folder, with sqlite-vec loaded from
// `vecExtension` (docs/decisions/0132-kb-spike.md).
export const openKbDatabase = (
	dir: string,
	vecExtension: string,
): DatabaseSync => {
	const path = dir === ":memory:" ? dir : join(dir, "kb.db");
	if (dir !== ":memory:") mkdirSync(dir, { recursive: true });
	const db = new DatabaseSync(path, { allowExtension: true });
	db.loadExtension(vecExtension);
	db.enableLoadExtension(false);
	db.exec("PRAGMA journal_mode = WAL");
	db.exec("PRAGMA synchronous = NORMAL");
	db.exec("PRAGMA foreign_keys = ON");
	migrate(db, migrations);
	return db;
};
