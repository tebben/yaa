import type { DatabaseSync } from "node:sqlite";
import { type Space, spaceKind, spacePrivacy } from "@yaa/contracts/kb";
import * as z from "zod";

const spaceRow = z.object({
	id: z.string(),
	kind: spaceKind,
	name: z.string(),
	privacy: spacePrivacy,
	documents: z.number(),
	facts: z.number(),
});

export type SpaceSpec = Pick<Space, "id" | "kind" | "name" | "privacy">;

// Spaces (docs/spec/16-knowledge-base.md, Spaces and grants). Core says
// which exist; a space's documents and facts go with it.
export const createSpaces = (db: DatabaseSync) => ({
	list(): Space[] {
		return db
			.prepare(
				`SELECT s.id, s.kind, s.name, s.privacy,
				(SELECT count(*) FROM documents d WHERE d.space = s.id) AS documents,
				(SELECT count(*) FROM facts f WHERE f.space = s.id AND f.status = 'active') AS facts
				FROM spaces s
				ORDER BY CASE s.kind WHEN 'personal' THEN 0 WHEN 'work' THEN 1 ELSE 2 END, s.name`,
			)
			.all()
			.map((raw) => spaceRow.parse(raw));
	},
	// Adds the spaces missing, and renames those whose name changed; the
	// privacy the user set is kept.
	ensure(spaces: readonly SpaceSpec[]) {
		const upsert = db.prepare(
			`INSERT INTO spaces (id, kind, name, privacy) VALUES (?, ?, ?, ?)
			ON CONFLICT (id) DO UPDATE SET name = excluded.name`,
		);
		for (const space of spaces) {
			upsert.run(space.id, space.kind, space.name, space.privacy);
		}
	},
	// The spaces a principal, such as "project:<id>" for a project's agents,
	// was granted beyond its own.
	granted(principal: string): string[] {
		return db
			.prepare("SELECT space FROM grants WHERE principal = ? ORDER BY space")
			.all(principal)
			.map((raw) => z.object({ space: z.string() }).parse(raw).space);
	},
	// Who was granted the space.
	grantees(space: string): string[] {
		return db
			.prepare(
				"SELECT principal FROM grants WHERE space = ? ORDER BY principal",
			)
			.all(space)
			.map((raw) => z.object({ principal: z.string() }).parse(raw).principal);
	},
	grant(principal: string, space: string, granted: boolean) {
		if (granted) {
			db.prepare(
				"INSERT OR IGNORE INTO grants (principal, space, rights) VALUES (?, ?, 'propose')",
			).run(principal, space);
		} else {
			db.prepare("DELETE FROM grants WHERE principal = ? AND space = ?").run(
				principal,
				space,
			);
		}
	},
	has: (id: string) =>
		db.prepare("SELECT 1 FROM spaces WHERE id = ?").get(id) !== undefined,
});
