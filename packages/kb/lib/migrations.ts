import type { Migrations } from "@yaa/core/storage";

// Append only (packages/core/lib/storage/migrate.ts). Tables:
// docs/spec/16-knowledge-base.md, Storage.
export const migrations: Migrations = [
	`CREATE TABLE spaces (
		id TEXT PRIMARY KEY,
		kind TEXT NOT NULL,
		name TEXT NOT NULL,
		privacy TEXT NOT NULL
	) STRICT;
	CREATE TABLE sources (
		id INTEGER PRIMARY KEY,
		path TEXT NOT NULL UNIQUE,
		space TEXT NOT NULL REFERENCES spaces (id) ON DELETE CASCADE,
		mode TEXT NOT NULL,
		synced_at INTEGER
	) STRICT;
	CREATE TABLE documents (
		id INTEGER PRIMARY KEY,
		space TEXT NOT NULL REFERENCES spaces (id) ON DELETE CASCADE,
		source INTEGER REFERENCES sources (id) ON DELETE SET NULL,
		title TEXT NOT NULL,
		-- 1 once the user named it: extraction then keeps the title.
		named INTEGER NOT NULL DEFAULT 0,
		kind TEXT NOT NULL,
		source_uri TEXT,
		hash TEXT NOT NULL,
		bytes INTEGER NOT NULL,
		pages INTEGER,
		author TEXT,
		date INTEGER,
		changed_at INTEGER,
		added_at INTEGER NOT NULL,
		meta TEXT NOT NULL DEFAULT '{}',
		tags TEXT NOT NULL DEFAULT '[]',
		pipeline INTEGER NOT NULL DEFAULT 0
	) STRICT;
	CREATE INDEX documents_by_space ON documents (space, added_at DESC);
	CREATE INDEX documents_by_uri ON documents (source_uri);
	CREATE TABLE blocks (
		document INTEGER NOT NULL REFERENCES documents (id) ON DELETE CASCADE,
		ord INTEGER NOT NULL,
		type TEXT NOT NULL,
		level INTEGER NOT NULL,
		text TEXT NOT NULL,
		page INTEGER,
		PRIMARY KEY (document, ord)
	) STRICT;
	CREATE TABLE chunks (
		id INTEGER PRIMARY KEY,
		document INTEGER NOT NULL REFERENCES documents (id) ON DELETE CASCADE,
		ord INTEGER NOT NULL,
		heading_path TEXT NOT NULL,
		text TEXT NOT NULL,
		context TEXT NOT NULL,
		page_from INTEGER,
		page_to INTEGER,
		pipeline INTEGER NOT NULL
	) STRICT;
	CREATE INDEX chunks_by_document ON chunks (document, ord);
	CREATE VIRTUAL TABLE chunks_fts USING fts5 (
		title, heading, text,
		tokenize = 'unicode61 remove_diacritics 2'
	);
	CREATE TRIGGER chunks_indexed AFTER INSERT ON chunks BEGIN
		INSERT INTO chunks_fts (rowid, title, heading, text) VALUES (
			new.id,
			(SELECT title FROM documents WHERE id = new.document),
			(SELECT group_concat(value, ' ') FROM json_each(new.heading_path)),
			new.text
		);
	END;
	CREATE TRIGGER chunks_unindexed AFTER DELETE ON chunks BEGIN
		DELETE FROM chunks_fts WHERE rowid = old.id;
	END;
	CREATE TRIGGER documents_retitled AFTER UPDATE OF title ON documents BEGIN
		UPDATE chunks_fts SET title = new.title
		WHERE rowid IN (SELECT id FROM chunks WHERE document = new.id);
	END;
	CREATE TABLE facts (
		id INTEGER PRIMARY KEY,
		space TEXT NOT NULL REFERENCES spaces (id) ON DELETE CASCADE,
		title TEXT NOT NULL,
		body TEXT NOT NULL,
		tags TEXT NOT NULL,
		applies_to TEXT NOT NULL,
		status TEXT NOT NULL,
		author TEXT NOT NULL,
		review_at INTEGER,
		created_at INTEGER NOT NULL,
		updated_at INTEGER NOT NULL
	) STRICT;
	CREATE VIRTUAL TABLE facts_fts USING fts5 (
		title, body, keywords,
		tokenize = 'unicode61 remove_diacritics 2'
	);
	CREATE TRIGGER facts_indexed AFTER INSERT ON facts BEGIN
		INSERT INTO facts_fts (rowid, title, body, keywords) VALUES (
			new.id, new.title, new.body,
			(SELECT group_concat(value, ' ') FROM (
				SELECT value FROM json_each(new.tags)
				UNION ALL SELECT value FROM json_each(new.applies_to, '$.keywords')))
		);
	END;
	CREATE TRIGGER facts_reindexed AFTER UPDATE ON facts BEGIN
		DELETE FROM facts_fts WHERE rowid = old.id;
		INSERT INTO facts_fts (rowid, title, body, keywords) VALUES (
			new.id, new.title, new.body,
			(SELECT group_concat(value, ' ') FROM (
				SELECT value FROM json_each(new.tags)
				UNION ALL SELECT value FROM json_each(new.applies_to, '$.keywords')))
		);
	END;
	CREATE TRIGGER facts_unindexed AFTER DELETE ON facts BEGIN
		DELETE FROM facts_fts WHERE rowid = old.id;
	END;
	CREATE TABLE jobs (
		document INTEGER PRIMARY KEY REFERENCES documents (id) ON DELETE CASCADE,
		stage TEXT NOT NULL,
		state TEXT NOT NULL,
		error TEXT,
		at INTEGER NOT NULL
	) STRICT;
	CREATE TABLE history (
		document INTEGER NOT NULL REFERENCES documents (id) ON DELETE CASCADE,
		stage TEXT NOT NULL,
		at INTEGER NOT NULL,
		note TEXT NOT NULL,
		ms REAL NOT NULL
	) STRICT;
	CREATE INDEX history_by_document ON history (document, at);
	CREATE TABLE grants (
		principal TEXT NOT NULL,
		space TEXT NOT NULL REFERENCES spaces (id) ON DELETE CASCADE,
		rights TEXT NOT NULL,
		PRIMARY KEY (principal, space)
	) STRICT;`,
	// The pages, as a JSON array of numbers, that have no text layer and
	// wait for OCR.
	`ALTER TABLE documents ADD COLUMN ocr_pages TEXT NOT NULL DEFAULT '[]';`,
	// What enrichment found: a one-line summary and an ISO 639-1 language,
	// and the summary model that wrote them, if one did. Where the title
	// came from replaces whether the user named it: its file's name, the
	// file itself, enrichment or the user.
	`ALTER TABLE documents ADD COLUMN summary TEXT;
	ALTER TABLE documents ADD COLUMN language TEXT;
	ALTER TABLE documents ADD COLUMN described_by TEXT;
	ALTER TABLE documents ADD COLUMN title_by TEXT NOT NULL DEFAULT 'name';
	UPDATE documents SET title_by = CASE
		WHEN named THEN 'user'
		WHEN source_uri IS NULL OR source_uri LIKE '%' || title THEN 'name'
		ELSE 'file' END;
	ALTER TABLE documents DROP COLUMN named;`,
	// A space's settings: what reads its scans, what summarises it ("default",
	// "off" or a model's id) and its tag vocabulary as a JSON array.
	`ALTER TABLE spaces ADD COLUMN ocr TEXT NOT NULL DEFAULT 'default';
	ALTER TABLE spaces ADD COLUMN summary TEXT NOT NULL DEFAULT 'default';
	ALTER TABLE spaces ADD COLUMN vocabulary TEXT NOT NULL DEFAULT '[]';`,
	// How many days a space keeps documents added by hand (null for ever),
	// the tags the user dismissed as suggestions there, and the new tags a
	// summary model suggested for a document, as JSON arrays.
	`ALTER TABLE spaces ADD COLUMN expiry_days INTEGER;
	ALTER TABLE spaces ADD COLUMN dismissed TEXT NOT NULL DEFAULT '[]';
	ALTER TABLE documents ADD COLUMN suggested_tags TEXT NOT NULL DEFAULT '[]';
	CREATE INDEX documents_by_source ON documents (source);`,
	// Sources other than folders: a project's issues or change requests, or
	// a plugin's source, whose path is "<kind>:<ref>"; the name the user
	// reads, the cursor the next sync starts from and why the last failed.
	// A document's file name.
	// What plugins asked to use, waiting or refused; a grant's rights are
	// now "propose" for a project's agents, or "read" or "write" for a
	// plugin.
	`ALTER TABLE sources ADD COLUMN kind TEXT NOT NULL DEFAULT 'folder';
	ALTER TABLE sources ADD COLUMN name TEXT NOT NULL DEFAULT '';
	ALTER TABLE sources ADD COLUMN cursor TEXT;
	ALTER TABLE sources ADD COLUMN error TEXT;
	-- The name of the file a document was made from, which says which
	-- plugin's extractor reads a format the KB does not.
	ALTER TABLE documents ADD COLUMN file_name TEXT;
	-- A folder's name is its last part.
	UPDATE sources SET name = replace(path, rtrim(path, replace(path, '/', '')), '');
	CREATE TABLE access_requests (
		plugin TEXT NOT NULL,
		space TEXT NOT NULL REFERENCES spaces (id) ON DELETE CASCADE,
		rights TEXT NOT NULL,
		reason TEXT NOT NULL,
		state TEXT NOT NULL,
		at INTEGER NOT NULL,
		PRIMARY KEY (plugin, space)
	) STRICT;`,
];
