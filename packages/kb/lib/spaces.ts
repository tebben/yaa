import type { DatabaseSync } from "node:sqlite";
import {
	type AccessRequest,
	accessRequest,
	type KbRights,
	kbRights,
	pluginPrincipal,
	type Space,
	type SpacePatch,
	type SpacePrivacy,
	type SpaceSettings,
	spaceKind,
	spacePrivacy,
} from "@yaa/contracts/kb";
import * as z from "zod";

const spaceRow = z.object({
	id: z.string(),
	kind: spaceKind,
	name: z.string(),
	privacy: spacePrivacy,
	documents: z.number(),
	facts: z.number(),
	ocr: z.string(),
	summary: z.string(),
	vocabulary: z.string(),
	expiry_days: z.number().nullable(),
});

const settingsRow = spaceRow.pick({
	ocr: true,
	summary: true,
	vocabulary: true,
	expiry_days: true,
});

const tagList = z.array(z.string());

const toSettings = (row: z.infer<typeof settingsRow>): SpaceSettings => ({
	ocr: row.ocr,
	summary: row.summary,
	vocabulary: tagList.parse(JSON.parse(row.vocabulary)),
	expiryDays: row.expiry_days,
});

const readSettings = (db: DatabaseSync, id: string): SpaceSettings => {
	const raw = db
		.prepare(
			"SELECT ocr, summary, vocabulary, expiry_days FROM spaces WHERE id = ?",
		)
		.get(id);
	if (raw === undefined) throw new Error(`No space ${id}`);
	return toSettings(settingsRow.parse(raw));
};

const dismissedRow = z.object({ dismissed: z.string() });

const readDismissed = (db: DatabaseSync, id: string): string[] =>
	tagList.parse(
		JSON.parse(
			dismissedRow.parse(
				db.prepare("SELECT dismissed FROM spaces WHERE id = ?").get(id),
			).dismissed,
		),
	);

const grantRow = z.object({
	space: z.string(),
	rights: z.enum(["read", "write", "propose"]),
});
const granteeRow = z.object({
	principal: z.string(),
	rights: grantRow.shape.rights,
});

export type Grant = z.infer<typeof grantRow>;

export type SpaceSpec = Pick<Space, "id" | "kind" | "name" | "privacy">;

// Spaces (docs/spec/16-knowledge-base.md, Spaces and grants). Core says
// which exist; a space's documents and facts go with it.
export const createSpaces = (db: DatabaseSync) => ({
	list(): Space[] {
		return db
			.prepare(
				`SELECT s.id, s.kind, s.name, s.privacy, s.ocr, s.summary, s.vocabulary, s.expiry_days,
				(SELECT count(*) FROM documents d WHERE d.space = s.id) AS documents,
				(SELECT count(*) FROM facts f WHERE f.space = s.id AND f.status = 'active') AS facts
				FROM spaces s
				ORDER BY CASE s.kind WHEN 'personal' THEN 0 WHEN 'work' THEN 1 ELSE 2 END, s.name`,
			)
			.all()
			.map((raw) => {
				const row = spaceRow.parse(raw);
				return {
					id: row.id,
					kind: row.kind,
					name: row.name,
					privacy: row.privacy,
					documents: row.documents,
					facts: row.facts,
					settings: toSettings(row),
				};
			});
	},
	settings: (id: string) => readSettings(db, id),
	privacy(id: string): SpacePrivacy {
		const raw = db.prepare("SELECT privacy FROM spaces WHERE id = ?").get(id);
		if (raw === undefined) throw new Error(`No space ${id}`);
		return z.object({ privacy: spacePrivacy }).parse(raw).privacy;
	},
	update(id: string, { privacy, ...settings }: SpacePatch) {
		const next = { ...readSettings(db, id), ...settings };
		db.prepare(
			"UPDATE spaces SET ocr = ?, summary = ?, vocabulary = ?, expiry_days = ? WHERE id = ?",
		).run(
			next.ocr,
			next.summary,
			JSON.stringify(next.vocabulary),
			next.expiryDays,
			id,
		);
		if (privacy !== undefined) {
			db.prepare("UPDATE spaces SET privacy = ? WHERE id = ?").run(privacy, id);
		}
	},
	// The tags the user dismissed as suggestions in the space.
	dismissed: (id: string) => readDismissed(db, id),
	dismiss(id: string, tag: string) {
		db.prepare("UPDATE spaces SET dismissed = ? WHERE id = ?").run(
			JSON.stringify([...new Set([...readDismissed(db, id), tag])]),
			id,
		);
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
	// The spaces a principal, "project:<id>" for a project's agents or
	// "plugin:<id>", was granted beyond its own, with its rights there.
	granted(principal: string): Grant[] {
		return db
			.prepare(
				"SELECT space, rights FROM grants WHERE principal = ? ORDER BY space",
			)
			.all(principal)
			.map((raw) => grantRow.parse(raw));
	},
	// Who was granted the space, with what rights.
	grantees(space: string): { principal: string; rights: Grant["rights"] }[] {
		return db
			.prepare(
				"SELECT principal, rights FROM grants WHERE space = ? ORDER BY principal",
			)
			.all(space)
			.map((raw) => granteeRow.parse(raw));
	},
	// Grants the space, or takes it away with `rights` undefined; a
	// project's agents propose.
	grant(principal: string, space: string, rights: Grant["rights"] | undefined) {
		if (rights === undefined) {
			db.prepare("DELETE FROM grants WHERE principal = ? AND space = ?").run(
				principal,
				space,
			);
			return;
		}
		db.prepare(
			`INSERT INTO grants (principal, space, rights) VALUES (?, ?, ?)
			ON CONFLICT (principal, space) DO UPDATE SET rights = excluded.rights`,
		).run(principal, space, rights);
	},
	// What plugins asked to use, newest first.
	accessRequests(): AccessRequest[] {
		return db
			.prepare(
				"SELECT plugin, space, rights, reason, state, at FROM access_requests ORDER BY at DESC",
			)
			.all()
			.map((raw) => accessRequest.parse(raw));
	},
	accessRequest(plugin: string, space: string): AccessRequest | undefined {
		const raw = db
			.prepare(
				"SELECT plugin, space, rights, reason, state, at FROM access_requests WHERE plugin = ? AND space = ?",
			)
			.get(plugin, space);
		return raw === undefined ? undefined : accessRequest.parse(raw);
	},
	// A plugin's ask waits for the user, unless it was refused: then it
	// stays refused.
	askAccess(
		plugin: string,
		space: string,
		rights: KbRights,
		reason: string,
		at: number,
	) {
		db.prepare(
			`INSERT INTO access_requests (plugin, space, rights, reason, state, at)
			VALUES (?, ?, ?, ?, 'waiting', ?)
			ON CONFLICT (plugin, space) DO UPDATE SET rights = excluded.rights,
			reason = excluded.reason, at = excluded.at
			WHERE access_requests.state = 'waiting'`,
		).run(plugin, space, rights, reason, at);
	},
	// Allowing grants what was asked and drops the ask; refusing keeps it,
	// refused.
	answerAccess(plugin: string, space: string, allow: boolean): KbRights {
		const asked = db
			.prepare(
				"SELECT rights FROM access_requests WHERE plugin = ? AND space = ?",
			)
			.get(plugin, space);
		if (asked === undefined) {
			throw new Error(`Plugin ${plugin} did not ask for ${space}`);
		}
		const { rights } = z.object({ rights: kbRights }).parse(asked);
		if (allow) {
			db.prepare(
				`INSERT INTO grants (principal, space, rights) VALUES (?, ?, ?)
				ON CONFLICT (principal, space) DO UPDATE SET rights = excluded.rights`,
			).run(pluginPrincipal(plugin), space, rights);
			db.prepare(
				"DELETE FROM access_requests WHERE plugin = ? AND space = ?",
			).run(plugin, space);
		} else {
			db.prepare(
				"UPDATE access_requests SET state = 'refused' WHERE plugin = ? AND space = ?",
			).run(plugin, space);
		}
		return rights;
	},
	has: (id: string) =>
		db.prepare("SELECT 1 FROM spaces WHERE id = ?").get(id) !== undefined,
});
