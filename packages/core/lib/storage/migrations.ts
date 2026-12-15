import type { Migrations } from "./migrate.ts";

export const migrations: Migrations = [
	// 1: the event log (docs/glossary.md). `event` holds the whole event as
	// JSON; `type` is copied out of it for filtering.
	`CREATE TABLE events (
		seq INTEGER PRIMARY KEY AUTOINCREMENT,
		at INTEGER NOT NULL,
		type TEXT NOT NULL,
		event TEXT NOT NULL
	) STRICT;
	CREATE INDEX events_by_type ON events (type, seq);`,
	// 2: saved dock layouts, one per scope.
	`CREATE TABLE layouts (
		scope TEXT PRIMARY KEY,
		layout TEXT NOT NULL,
		saved_at INTEGER NOT NULL
	) STRICT;`,
	// 3: the project list (docs/spec/02-worktrees.md), in the order added.
	`CREATE TABLE projects (
		id TEXT PRIMARY KEY,
		path TEXT NOT NULL UNIQUE,
		name TEXT NOT NULL,
		default_branch TEXT NOT NULL,
		added_at INTEGER NOT NULL
	) STRICT;`,
	// 4: worktrees (docs/spec/02-worktrees.md), with the main checkout of
	// each project as index 0, and layouts kept per worktree instead of one
	// for the app.
	`CREATE TABLE worktrees (
		id TEXT PRIMARY KEY,
		project_id TEXT NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
		branch TEXT NOT NULL,
		path TEXT NOT NULL UNIQUE,
		idx INTEGER NOT NULL,
		created_at INTEGER NOT NULL,
		UNIQUE (project_id, idx)
	) STRICT;
	INSERT INTO worktrees (id, project_id, branch, path, idx, created_at)
		SELECT lower(hex(randomblob(16))), id, default_branch, path, 0, added_at
		FROM projects;
	DROP TABLE layouts;
	CREATE TABLE layouts (
		worktree_id TEXT PRIMARY KEY REFERENCES worktrees (id) ON DELETE CASCADE,
		layout TEXT NOT NULL,
		saved_at INTEGER NOT NULL
	) STRICT;`,
	// 5: what plugins keep per worktree (docs/spec/03-plugins.md).
	`CREATE TABLE plugin_storage (
		plugin TEXT NOT NULL,
		worktree_id TEXT NOT NULL REFERENCES worktrees (id) ON DELETE CASCADE,
		key TEXT NOT NULL,
		value TEXT NOT NULL,
		PRIMARY KEY (plugin, worktree_id, key)
	) STRICT;`,
	// 6: each worktree's terminals, so they open again where they were
	// (docs/spec/07-editor-files-terminal.md).
	`CREATE TABLE terminals (
		id TEXT PRIMARY KEY,
		worktree_id TEXT NOT NULL REFERENCES worktrees (id) ON DELETE CASCADE,
		cwd TEXT NOT NULL
	) STRICT;`,
	// 7: chats with their events, so they reopen after a restart
	// (docs/spec/11-platform-services.md). `agent_session` is the agent's own
	// session id, which resuming needs; `event` is an agent event as JSON.
	// `app_state` holds what the app reopens with, such as where the window
	// was, as JSON by key.
	`CREATE TABLE chats (
		id TEXT PRIMARY KEY,
		worktree_id TEXT NOT NULL REFERENCES worktrees (id) ON DELETE CASCADE,
		provider TEXT NOT NULL,
		agent_session TEXT NOT NULL,
		created_at INTEGER NOT NULL
	) STRICT;
	CREATE TABLE chat_events (
		chat_id TEXT NOT NULL REFERENCES chats (id) ON DELETE CASCADE,
		seq INTEGER NOT NULL,
		event TEXT NOT NULL,
		PRIMARY KEY (chat_id, seq)
	) STRICT;
	CREATE TABLE app_state (
		key TEXT PRIMARY KEY,
		value TEXT NOT NULL
	) STRICT;`,
	// 8: when a worktree was put away with its folder, branch and chats kept
	// (docs/spec/02-worktrees.md); null while it is in use.
	"ALTER TABLE worktrees ADD COLUMN settled_at INTEGER;",
	// 9: how far a worktree's agents go without asking
	// (docs/spec/11-platform-services.md).
	"ALTER TABLE worktrees ADD COLUMN permission_mode TEXT NOT NULL DEFAULT 'ask' CHECK (permission_mode IN ('ask', 'risky', 'allow'));",
	// 10: the MCP servers and skills switched off, per layer
	// (docs/spec/09-mcp-skills.md). `scope` is `app`, `project:<id>` or
	// `worktree:<id>`; the ids are repeated so a layer goes with what it
	// belongs to. `toggles` is the layer's settings as JSON.
	`CREATE TABLE context_toggles (
		scope TEXT PRIMARY KEY,
		project_id TEXT REFERENCES projects (id) ON DELETE CASCADE,
		worktree_id TEXT REFERENCES worktrees (id) ON DELETE CASCADE,
		toggles TEXT NOT NULL
	) STRICT;`,
	// 11: a config option offers each value once. Chats stored before core saw
	// to that (docs/spec/05-agents-chat.md) list some twice, as Copilot CLI
	// does its model `auto`; the first entry stays, as it does for new events.
	`UPDATE chat_events SET event = json_set(event, '$.options', json((
		SELECT json_group_array(json(
			CASE WHEN json_type(o.value, '$.choices') IS NULL THEN o.value
			ELSE json_set(o.value, '$.choices', json((
				SELECT json_group_array(json(c.value) ORDER BY c.key)
				FROM json_each(o.value, '$.choices') AS c
				WHERE NOT EXISTS (
					SELECT 1 FROM json_each(o.value, '$.choices') AS earlier
					WHERE earlier.key < c.key
						AND earlier.value ->> 'value' = c.value ->> 'value'
				)
			)))
			END
		) ORDER BY o.key)
		FROM json_each(chat_events.event, '$.options') AS o
	)))
	WHERE event ->> 'type' = 'config';`,
	// 12: views, shared by a project's worktrees, and the view each worktree
	// shows (docs/decisions/0069-views.md). The layout a project's worktrees
	// saved last becomes its first view.
	`CREATE TABLE project_views (
		project_id TEXT PRIMARY KEY REFERENCES projects (id) ON DELETE CASCADE,
		views TEXT NOT NULL
	) STRICT;
	CREATE TABLE worktree_views (
		worktree_id TEXT PRIMARY KEY REFERENCES worktrees (id) ON DELETE CASCADE,
		view_id TEXT NOT NULL
	) STRICT;
	INSERT INTO project_views (project_id, views)
		SELECT w.project_id, json_array(json_object(
			'id', 'code', 'name', 'Code', 'preset', 'code', 'layout', l.layout
		))
		FROM layouts AS l
		JOIN worktrees AS w ON w.id = l.worktree_id
		WHERE l.worktree_id = (
			SELECT newest.worktree_id FROM layouts AS newest
			JOIN worktrees AS other ON other.id = newest.worktree_id
			WHERE other.project_id = w.project_id
			ORDER BY newest.saved_at DESC, newest.worktree_id LIMIT 1
		);
	DROP TABLE layouts;`,
	// 13: the chat each worktree has active, which views send to
	// (docs/spec/05-agents-chat.md).
	`CREATE TABLE active_chats (
		worktree_id TEXT PRIMARY KEY REFERENCES worktrees (id) ON DELETE CASCADE,
		chat_id TEXT NOT NULL REFERENCES chats (id) ON DELETE CASCADE
	) STRICT;`,
	// 14: comments on a worktree's lines (docs/spec/06-git-review-pr.md).
	// `annotation` holds the whole of one as JSON.
	`CREATE TABLE annotations (
		id TEXT PRIMARY KEY,
		worktree_id TEXT NOT NULL REFERENCES worktrees (id) ON DELETE CASCADE,
		annotation TEXT NOT NULL
	) STRICT;
	CREATE INDEX annotations_by_worktree ON annotations (worktree_id);`,
	// 15: a worktree without a permission mode of its own follows the default
	// (docs/decisions/0075-default-permission-mode.md). Every worktree had
	// `ask` until it was given another, so that one now means none.
	`ALTER TABLE worktrees ADD COLUMN own_permission_mode TEXT CHECK (own_permission_mode IN ('ask', 'risky', 'allow'));
	UPDATE worktrees SET own_permission_mode = NULLIF(permission_mode, 'ask');
	ALTER TABLE worktrees DROP COLUMN permission_mode;
	ALTER TABLE worktrees RENAME COLUMN own_permission_mode TO permission_mode;`,
	// 16: app-wide values a plugin keeps outside any worktree, such as for a
	// top-level section (docs/spec/03-plugins.md).
	`CREATE TABLE plugin_app_storage (
		plugin TEXT NOT NULL,
		key TEXT NOT NULL,
		value TEXT NOT NULL,
		PRIMARY KEY (plugin, key)
	) STRICT;`,
	// 17: what agents used, and the worktrees and projects yaa no longer lists
	// (docs/spec/08-usage-cost.md). None of it references what is listed, so
	// that it outlives it.
	`CREATE TABLE usage (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		ended_at INTEGER NOT NULL,
		project_id TEXT NOT NULL,
		worktree_id TEXT NOT NULL,
		branch TEXT NOT NULL,
		chat_id TEXT NOT NULL,
		provider TEXT NOT NULL,
		model TEXT,
		input_tokens INTEGER,
		cached_tokens INTEGER,
		output_tokens INTEGER,
		agent_time INTEGER NOT NULL
	) STRICT;
	CREATE INDEX usage_by_worktree ON usage (worktree_id);
	CREATE TABLE removed_worktrees (
		id TEXT PRIMARY KEY,
		project_id TEXT NOT NULL,
		branch TEXT NOT NULL,
		removed_at INTEGER NOT NULL
	) STRICT;
	CREATE TABLE removed_projects (
		path TEXT PRIMARY KEY,
		id TEXT NOT NULL UNIQUE,
		removed_at INTEGER NOT NULL
	) STRICT;`,
	// 18: connector secrets (encrypted by Electron safeStorage) and per-project
	// connector choices until M6 project settings take them over
	// (docs/spec/04-connectors.md, docs/spec/11-platform-services.md).
	`CREATE TABLE secrets (
		plugin TEXT NOT NULL,
		key TEXT NOT NULL,
		ciphertext TEXT NOT NULL,
		PRIMARY KEY (plugin, key)
	) STRICT;
	CREATE TABLE project_connectors (
		project_id TEXT PRIMARY KEY REFERENCES projects (id) ON DELETE CASCADE,
		source_control TEXT,
		issue_tracker TEXT,
		config TEXT NOT NULL DEFAULT '{}'
	) STRICT;`,
	// 19: a project's overview layout, and what plugins keep for a project
	// (docs/spec/02-worktrees.md, docs/spec/03-plugins.md).
	`CREATE TABLE project_overview (
		project_id TEXT PRIMARY KEY REFERENCES projects (id) ON DELETE CASCADE,
		layout TEXT NOT NULL
	) STRICT;
	CREATE TABLE plugin_project_storage (
		plugin TEXT NOT NULL,
		project_id TEXT NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
		key TEXT NOT NULL,
		value TEXT NOT NULL,
		PRIMARY KEY (plugin, project_id, key)
	) STRICT;
	CREATE INDEX usage_by_project ON usage (project_id, ended_at);`,
	// 20: the issue a worktree was started from, as JSON
	// (docs/spec/04-connectors.md).
	"ALTER TABLE worktrees ADD COLUMN issue TEXT;",
	// 21: an annotation's lines become one of its anchors, and it gains an
	// author, a thread and what a review keeps; a worktree's review
	// (docs/spec/14-review.md), as JSON.
	`UPDATE annotations SET annotation = json_object(
		'id', annotation ->> '$.id',
		'anchor', json_object(
			'scope', 'lines',
			'path', annotation ->> '$.path',
			'source', annotation ->> '$.source',
			'startLine', annotation ->> '$.startLine',
			'endLine', annotation ->> '$.endLine',
			'snippet', annotation -> '$.snippet'
		),
		'author', json_object('kind', 'you'),
		'text', annotation ->> '$.text',
		'state', annotation ->> '$.state',
		'stale', annotation -> '$.stale',
		'replies', json_array(),
		'pick', 'no',
		'unread', json('false'),
		'at', CAST(unixepoch('subsec') * 1000 AS INTEGER)
	);
	CREATE TABLE reviews (
		worktree_id TEXT PRIMARY KEY REFERENCES worktrees (id) ON DELETE CASCADE,
		review TEXT NOT NULL
	) STRICT;`,
	// 22: a turn that ended was read, as far as the log knows
	// (docs/decisions/0101-unread-replies.md).
	`UPDATE events SET event = json_set(event, '$.unread', json('false'))
		WHERE type = 'chat.turn.ended';`,
	// 23: usage in five token buckets, and whether a prompt started it
	// (docs/decisions/0104-token-buckets.md). Earlier rows keep their meaning.
	`ALTER TABLE usage RENAME COLUMN cached_tokens TO cache_read_tokens;
	ALTER TABLE usage ADD COLUMN cache_write_tokens INTEGER;
	ALTER TABLE usage ADD COLUMN reasoning_tokens INTEGER;
	ALTER TABLE usage ADD COLUMN turn INTEGER NOT NULL DEFAULT 1;`,
	// 24: what a request asks, a reply's start and why a worktree is done, for
	// the worktree switcher (docs/decisions/0113-worktree-switcher.md); the
	// rows before say nothing. When the user last opened each worktree.
	`UPDATE events SET event = json_set(event, '$.kind', 'permission', '$.text', '')
		WHERE type = 'chat.request.opened';
	UPDATE events SET event = json_set(event, '$.reply', '')
		WHERE type = 'chat.turn.ended';
	UPDATE events SET event = json_set(event, '$.reason', '')
		WHERE type = 'worktree.done.set';
	CREATE TABLE visits (
		worktree_id TEXT PRIMARY KEY REFERENCES worktrees (id) ON DELETE CASCADE,
		at INTEGER NOT NULL
	) STRICT;`,
	// 25: the latest change request core saw for a worktree's branch, as JSON,
	// kept when the worktree is removed (docs/decisions/0115-git-flow-after-a-merge.md).
	`ALTER TABLE worktrees ADD COLUMN request TEXT;
	ALTER TABLE removed_worktrees ADD COLUMN request TEXT;`,
	// 26: each project's unsent New issue and the fields its last created
	// issue used, as JSON (docs/decisions/0118-new-issue.md).
	`CREATE TABLE new_issues (
		project_id TEXT PRIMARY KEY REFERENCES projects (id) ON DELETE CASCADE,
		unsent TEXT,
		remembered TEXT
	) STRICT;`,
	// 27: the SSH host a project's folders are on; none for one on this
	// machine (docs/decisions/0119-ssh-projects.md).
	"ALTER TABLE projects ADD COLUMN ssh_host TEXT;",
	// 28: settled worktrees are archived ones
	// (docs/decisions/0037-settled-worktrees.md).
	"ALTER TABLE worktrees RENAME COLUMN settled_at TO archived_at;",
	// 29: New issue no longer keeps an unsent issue, only the remembered
	// fields (docs/decisions/0118-new-issue.md).
	`DELETE FROM new_issues WHERE remembered IS NULL;
	ALTER TABLE new_issues DROP COLUMN unsent;`,
	// 30: workflow runs, each with the definition it started with, and the
	// log of events its state is derived from (docs/spec/10-workflows.md).
	`CREATE TABLE workflow_runs (
		id TEXT PRIMARY KEY,
		project_id TEXT NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
		workflow_id TEXT NOT NULL,
		scope TEXT NOT NULL,
		definition TEXT NOT NULL,
		started_at INTEGER NOT NULL,
		ended_at INTEGER
	) STRICT;
	CREATE TABLE workflow_run_events (
		run_id TEXT NOT NULL REFERENCES workflow_runs (id) ON DELETE CASCADE,
		seq INTEGER NOT NULL,
		at INTEGER NOT NULL,
		event TEXT NOT NULL,
		PRIMARY KEY (run_id, seq)
	) STRICT;`,
	// 31: the workflows armed in a project, with the definition they were
	// armed with and when a schedule last fired (docs/spec/10-workflows.md,
	// Triggers).
	`CREATE TABLE workflow_arming (
		project_id TEXT NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
		scope TEXT NOT NULL,
		workflow_id TEXT NOT NULL,
		definition_hash TEXT NOT NULL,
		push_without_asking INTEGER NOT NULL,
		armed_at INTEGER NOT NULL,
		last_fired INTEGER,
		PRIMARY KEY (project_id, scope, workflow_id)
	) STRICT;`,
	// 32: the app workflows turned off in a project (docs/spec/10-workflows.md,
	// Definition).
	`CREATE TABLE workflow_off (
		project_id TEXT NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
		workflow_id TEXT NOT NULL,
		PRIMARY KEY (project_id, workflow_id)
	) STRICT;`,
	// 33: bots, what the user set on each, and where its listening got to on
	// each channel (docs/spec/16-knowledge-base.md, Bots).
	`CREATE TABLE bots (
		id TEXT PRIMARY KEY,
		project_id TEXT NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
		definition TEXT NOT NULL,
		listening TEXT NOT NULL,
		created_at INTEGER NOT NULL
	) STRICT;`,
	// 34: the projects folded in the left menu (docs/spec/01-ui-layout-theming.md,
	// Left menu).
	`CREATE TABLE folded_projects (
		project_id TEXT PRIMARY KEY REFERENCES projects (id) ON DELETE CASCADE
	) STRICT;`,
	// 35: the OpenAI-compatible model servers the user added
	// (docs/spec/05-agents-chat.md, Model servers); their keys are in the
	// keyring.
	`CREATE TABLE model_servers (
		id TEXT PRIMARY KEY,
		name TEXT NOT NULL,
		url TEXT NOT NULL,
		private INTEGER NOT NULL,
		has_key INTEGER NOT NULL,
		created_at INTEGER NOT NULL
	) STRICT;`,
];
