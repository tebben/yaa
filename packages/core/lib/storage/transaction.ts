import type { DatabaseSync } from "node:sqlite";

// Applies all of what `work` writes, or none of it.
export const inTransaction = (db: DatabaseSync, work: () => void): void => {
	db.exec("BEGIN");
	try {
		work();
		db.exec("COMMIT");
	} catch (error) {
		db.exec("ROLLBACK");
		throw error;
	}
};
