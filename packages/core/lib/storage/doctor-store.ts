import type { DatabaseSync } from "node:sqlite";

// Whether the environment check has shown at a first start
// (docs/spec/11-platform-services.md, First run and environment check).
export type DoctorStore = {
	// True the first time it is asked, and never again.
	takeFirstRun(): boolean;
};

export const createDoctorStore = (db: DatabaseSync): DoctorStore => {
	const insert = db.prepare(
		`INSERT INTO app_state (key, value) VALUES ('doctorShown', 'true')
		ON CONFLICT (key) DO NOTHING`,
	);
	return {
		takeFirstRun: () => insert.run().changes > 0,
	};
};
