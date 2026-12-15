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
	// A document's tags move to a table of their own, each saying where it
	// came from; those it had already came from before that was kept.
	// Personal and Work become spaces of the user's own, made here once, as
	// core no longer keeps them; a user's space has an icon. Whether a
	// space's summary model suggests new tags. A source's filter. Batches
	// say what queued documents together, and a job how far its stage got.
	`CREATE TABLE document_tags (
		document INTEGER NOT NULL REFERENCES documents (id) ON DELETE CASCADE,
		tag TEXT NOT NULL,
		origin TEXT NOT NULL,
		PRIMARY KEY (document, tag)
	) STRICT;
	CREATE INDEX document_tags_by_tag ON document_tags (tag);
	INSERT OR IGNORE INTO document_tags (document, tag, origin)
		SELECT d.id, t.value, 'earlier' FROM documents d, json_each(d.tags) t;
	ALTER TABLE documents DROP COLUMN tags;
	ALTER TABLE spaces ADD COLUMN icon TEXT;
	ALTER TABLE spaces ADD COLUMN suggest_tags INTEGER NOT NULL DEFAULT 0;
	UPDATE spaces SET kind = 'user', icon = CASE kind WHEN 'personal' THEN 'user' ELSE 'briefcase' END
		WHERE kind IN ('personal', 'work');
	INSERT OR IGNORE INTO spaces (id, kind, name, privacy, icon) VALUES
		('personal', 'user', 'Personal', 'local', 'user'),
		('work', 'user', 'Work', 'agents', 'briefcase');
	ALTER TABLE sources ADD COLUMN filter TEXT NOT NULL DEFAULT '{}';
	CREATE TABLE batches (
		id INTEGER PRIMARY KEY,
		label TEXT NOT NULL,
		-- Null for a batch over every space, such as a model put to work.
		space TEXT REFERENCES spaces (id) ON DELETE CASCADE,
		source INTEGER REFERENCES sources (id) ON DELETE SET NULL,
		at INTEGER NOT NULL,
		total INTEGER NOT NULL DEFAULT 0,
		-- When its last document left the queue; null while some wait.
		done_at INTEGER
	) STRICT;
	ALTER TABLE jobs ADD COLUMN batch INTEGER REFERENCES batches (id) ON DELETE SET NULL;
	ALTER TABLE jobs ADD COLUMN done INTEGER;
	ALTER TABLE jobs ADD COLUMN total INTEGER;`,
	// Tags live on documents only: a space has no list of its own, and the
	// summary model picks from the tags its documents already have.
	`ALTER TABLE spaces DROP COLUMN vocabulary;`,
	// The model each processing step ran. A folder's files no extractor
	// reads. The items of a source the user deleted, which its syncs skip.
	// Who wrote a document's summary: enrichment, or the user, whose summary
	// enrichment keeps.
	`ALTER TABLE history ADD COLUMN model TEXT;
	ALTER TABLE documents ADD COLUMN summary_by TEXT NOT NULL DEFAULT 'enrich';
	ALTER TABLE sources ADD COLUMN skipped TEXT NOT NULL DEFAULT '[]';
	CREATE TABLE source_deleted (
		source INTEGER NOT NULL REFERENCES sources (id) ON DELETE CASCADE,
		uri TEXT NOT NULL,
		PRIMARY KEY (source, uri)
	) STRICT;`,
	// A space picks an agent's or a model server's model itself now, not
	// "agent" for the model Generated text named, a setting that is gone.
	`UPDATE spaces SET ocr = 'default' WHERE ocr = 'agent';
	UPDATE spaces SET summary = 'default' WHERE summary = 'agent';`,
	// What a space's "default" reads its scans and summarises it with,
	// where the user picked other than the built-in model.
	`CREATE TABLE engine_defaults (
		purpose TEXT PRIMARY KEY CHECK (purpose IN ('ocr', 'text')),
		engine TEXT NOT NULL
	) STRICT;`,
	// A folder's files waiting to stay unchanged long enough before they are
	// read. What a batch's sync did with each file after ingest.
	`ALTER TABLE sources ADD COLUMN waiting TEXT NOT NULL DEFAULT '[]';
	ALTER TABLE batches ADD COLUMN settled TEXT NOT NULL DEFAULT '[]';`,
];
