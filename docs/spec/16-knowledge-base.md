## Knowledge base

Lands in: Knowledge base track, K1 (`docs/plan.md`), beside the milestones.

The knowledge base (KB) holds what agents cannot see in a worktree: documents, notes, issues, mail and facts the user wants remembered. Agents, plugins and later bots search it and get evidence with citations; they answer, the KB does not. It runs locally, ships without bundled models, and works without yaa as a CLI and an MCP server. Choices and rejected options: `docs/decisions/0131-knowledge-base.md`.

- **Engine:** `@yaa/kb`, a package that imports nothing from Electron. In yaa it runs in a process of its own, which core's supervisor starts, restarts and stops, so ingest never slows the UI, core or the agents.
- **Core is the only door.** Agents, plugins and the Knowledge section reach the KB through core, which checks every request against the caller's grant and the space's privacy before passing it on. The protocol is typed in `contracts`, as the plugin host's is.
- **Evidence, not answers.** The KB searches, returns passages and cites them. It has no endpoint that writes an answer.
- **Not code.** Repositories are not ingested by default: agents already read the worktree. Issues, change request discussions, docs and decisions are.

### Storage

- A KB is a folder outside the app's database: `kb.db`, a SQLite database in WAL mode, and `blobs/`, the original files named by their SHA-256.
- Originals are the truth. Every derived row records the pipeline version and the model that made it, so a new embedding model is a background re-index, not a migration.
- `kb.db` is opened with `node:sqlite` (`docs/decisions/0019-native-modules-node-sqlite.md`) with extensions allowed, for sqlite-vec, which Electron's `node:sqlite` loads and whose FTS5 it has (`docs/decisions/0132-kb-spike.md`).
- Tables: spaces, sources, documents (one space each), blocks (the structure: type, text, page, box, order), chunks (heading path, text, page range, context header), an FTS5 index over chunks, a sqlite-vec table per embedding model with int8 vectors, tags per space, jobs (the pipeline queue) and grants.
- The vector table is made when its model is first ready, with the chunk's space and kind as metadata columns so a search filters before it ranks, and triggers that drop a chunk's vector with the chunk. Each vector is scaled by its largest component before it is cut to 8 bits, which cosine distance ignores. Removing the model drops its table.
- A document keeps three dates apart, when it is from, when it changed at its source and when it was ingested, plus its source URI, author or sender, language, page count, and what else its source knows as JSON that filters can read.
- Block types are DocLang's element types: heading, paragraph, list, table, figure, formula and code, each with its page and box. The KB reads DocLang output itself and does not depend on its Python tooling.

### Ingest

- Ingest is a queue of stages kept in `jobs`: fetch, detect, extract, OCR, structure, enrich, chunk, embed and index; enrich comes before chunk, as each chunk's context header holds the summary. Each stage is idempotent and keyed by the content hash, so a quit resumes, an unchanged file costs nothing, and a document can be run again from any stage. K1 runs extract (which detects by extension), chunk, which also indexes the chunks for keyword search, and embed; K2 adds OCR after extract and enrich before chunk; the other stages join with their milestones. Embed skips a document while no embedding model is downloaded; once one is, every document with a chunk that has no vector is queued to embed, as is a document moved to another space, whose vectors go with the move. When a stage's output changes, the pipeline's version goes up, and on open every document chunked by an older version runs again from enrich. A document's status (processing, ready, failed) is its job's: none left means ready.
- **Extract:** Markdown, text, HTML and mail natively; PDF through pdf.js, its text layer with positions. A page without a usable text layer goes to OCR. Other formats are extractors that plugins contribute.
- **OCR** only for scanned pages and images, by the engine the space allows: the user's agent through core's one-shot (`05-agents-chat.md`, Generated text), in a space that allows agents, or a local model through the model runtime. Which local model is the default is decided by a bake-off on English, Dutch and French pages in K2 (open, see `docs/decisions/open-questions.md`). Classic OCR such as Tesseract is not used.
  - Extract records the pages with no text layer; an image (PNG, JPEG, WebP) is one such page. The OCR stage draws each page as a PNG, its longest side 1,540 pixels (pdf.js with `@napi-rs/canvas` for a PDF page), sends it to the vision model through `llama-server`'s chat endpoint with the model's prompt, greedy, and turns the answer (Markdown, plain text or DocTags, by model) into blocks on that page, merged in page order. A page is done once its blocks are stored, so a quit resumes at the next page.
  - Without an OCR model, the pages wait: the document is ready with what its text layer gave and shows how many pages wait. Once a model is downloaded, every document with waiting pages is queued from OCR.
  - **Agent OCR:** a space that allows agents may pick the user's agent instead. Each page goes to core as the KB's own request (`kbCoreProtocol`, on the KB's port beside core's requests), with a prompt asking for the page as Markdown; core refuses it for a local-only space, else runs a one-shot on the model picked in Settings under Generated text (`generate.knowledgeModel`) with the PNG as an image attachment. A fence around the reply is taken off and the Markdown read into blocks. With no model picked, or an agent that takes no images, the job fails with why. A space that picks the agent and is local only keeps its pages waiting, and says so.
- **Chunk** along the structure: split at headings, keep tables and code blocks whole, about 300 to 500 tokens, each chunk with its heading path.
- **Context header:** each chunk is embedded with its document's title, its heading path and the document's one-line summary before its text. Titles, summaries and tags are for people and filters, never embedded in place of the text.
- **Enrich** (K2): title, one-line summary, tags from the space's vocabulary, document date and language. Rules first (file name, PDF metadata, first heading, EXIF, mail headers); a model only when the user has picked one for the space, a local model or an agent's, as generated text has no default model (`docs/decisions/0061-generated-text.md`). A model may suggest new tags; they are added only when confirmed. The rules built so far: the title is the first heading, or the first line when the document opens with a short one, taken over the file's name or an earlier enrichment's title; the summary is the first sentence of the first paragraph of 40 characters or more; the date is the first written in the file's name, else in the top of the text, in the ways English, Dutch and French write it, taken only when the document has none; the language is English, Dutch, French or German by their common words, or none when the text is too short to tell. Each space picks its summary engine in its settings: Default, the summary model that is downloaded; Off, the rules alone; or a downloaded model by name. Downloading a summary model is the user's pick of it as the default. The model writes the title, the summary and the language (any language) over the rules', and its title replaces any but the user's; the date stays the rules'. It reads the first 6000 characters, answers in JSON held to a schema, and when it fails the rules' findings stand, the history says why, and the document is tried again when the KB next opens. Once it is downloaded, or a space picks it, every document there that it has not described is queued from enrich. Tags come from the space's vocabulary: by rules, those its title, headings or summary name as words (ignoring case and accents), applied to the space's documents as soon as the vocabulary changes; and by the model, up to five, held to the vocabulary by the schema. Tags join those the document has. The model also suggests up to three short new tags; those the vocabulary has or the user dismissed in that space are dropped, and the rest wait on the document until the user accepts one in the space's settings, which adds it to the vocabulary and to every document there it was suggested for, or dismisses it, so it is not suggested there again. A space that allows agents may pick the user's agent as its summary engine: the same prompt goes through core's one-shot, as for agent OCR, asking for the JSON object alone, and the object is taken from the reply.

### Search

- A search names a query and may narrow the caller's spaces and filter by kind, language, tag, folder source and a range of the document's date. Each filter keeps documents with any of its values, and every filter given must hold; a date bound leaves out documents with no date. Filters apply in SQL before the ranks are fused: the keyword query filters in its WHERE; the vectors filter by space and kind themselves, and by the rest after, from four times as many neighbours. Facts are narrowed by tags only, the one filter they share. `kb.facets` gives the kinds, languages, tags and folder sources that some spaces' documents have, with counts, for the filter chips; a space's document list takes the same filter.
- It takes about 50 results each from FTS5 (BM25) and from the vectors, and fuses them by reciprocal rank. A downloaded reranker rescores the top 40 (K2): each passage is sent as its context header and text through `llama-server`'s `/v1/rerank`, the 40 are put in order of its score (the match probability), and the rest follow in fused order. The result says whether it reranked, and each passage carries its score and its place in the keyword and vector rankings; when the reranker fails, the fused order stands and the KB logs why.
- Matching facts come first, in a group of their own.
- Each hit comes with its neighbouring chunks or its section, and a citation: document, space, source link, page, heading path and box.
- Keyword search works with no model downloaded; vectors join once the embedding model is. The query is embedded with the model's instruction; a passage is embedded as its context header, then its text. Facts are matched by keyword only. A passage found by meaning alone has no highlighted words. The result says whether meaning took part; when the model cannot answer, the search falls back to keywords and logs why. It quotes each word of the query, so nothing typed is FTS5 syntax, matches the last as a prefix, and requires every word, falling back to any word when that finds nothing. It ranks the chunk's title, heading path and text in that order of weight, and returns the matched ranges for highlighting.
- Target: under 150 ms at p95 over 1 million chunks on a mid-range laptop, without rerank (proposed; measured from K1).
- The API: `search`, `get`, `ingest`, `remember`, `forget` and `watch` for events. The same calls back the MCP tools, the plugin API and the CLI.

### Spaces and grants

- Every document is in exactly one space. A space has a kind, a privacy level, an owner and optionally an expiry. The user sets a space's privacy, which `kb.spaces.ensure` keeps, and its expiry: how many days it keeps documents added by hand (a week, 30 days, 90 days or a year), looked for when the KB opens, every hour and when the expiry changes; a folder source keeps its own documents for as long as it is followed. Facts never expire.

| Kind | Made by | Default grant | Privacy default | Ends |
| --- | --- | --- | --- | --- |
| Personal | the user | none | local only | never |
| Work | the user | agents of the projects the user marks as work | agents allowed | never |
| Project | yaa, one per project | the project's worktree agents: read and propose | agents allowed | with the project |
| Plugin | a plugin, `plugin:<id>/<name>` | the plugin: write | as the plugin declares | with the plugin |
| Scratch | a bot or a worktree | its owner: write | as its parent | with its owner |

- A grant names a principal (an agent session, a bot, a plugin), spaces and rights: `read`, `propose` or `write`. A proposed write waits in the Knowledge section's inbox for the user. Agents get `propose`. In K1 the principal is a project, `project:<id>`, for its worktrees' agents: each reads its own project's space, and the user grants it Work, or another space, from the space's header in the Knowledge section.
- **Privacy follows where the reader's model runs.** A local-only space is read only by local code and local models: never by a cloud agent or bot, never by agent OCR or agent enrichment. There are no exceptions per bot; content a cloud bot may use goes in a space that allows agents.
- Plugins have full user permissions (`docs/decisions/0004-plugin-trust.md`), so their grants state intent rather than enforce it. Agents and bots reach the KB only through core, where grants are enforced.
- Short-term memory is a scratch space with an expiry. Long-term memory is notes and facts in spaces. There is no separate memory store.

### Facts

- A fact is a short statement an agent must get right, such as how to deploy to the company cloud: a title, Markdown up to about 2,000 characters, a space, tags, optionally what it applies to (projects, paths, keywords), who wrote it, and a review date.
- Facts are written in the Knowledge section or proposed by an agent with `kb_remember`, which puts them in the inbox. They are not chunked.
- After its review date, the Knowledge section asks whether a fact still holds.
- A fact pinned to a project is offered to that project's agents through the `yaa` MCP server: `kb_search` puts the facts pinned to the session's project first, whatever the query, and the server's instructions tell the agent to search before it plans. Whether a provider should get them without a search, in the instructions, a resource or the first prompt, is open (`docs/decisions/open-questions.md`).

### Agents and plugins

- The `yaa` MCP server (`09-mcp-skills.md`) has `kb_search` (a query and optional filters; facts, then passages with citations and their neighbouring text, within the session's grant), `kb_get` (a document's extracted text, or one page of it) and `kb_remember` (a fact to propose, in the project's space and pinned to the project unless the agent says otherwise). A worktree's session is granted its project's space and the spaces the user adds for that project, without the local-only ones. Every session has its project's space, so the tools are always there.
- The plugin API gets a `kb` namespace (`03-plugins.md`): the same calls within the plugin's grant, `kbSpaces` in the manifest for spaces the plugin owns, `kb.requestAccess` for others, which the user approves once, and contribution points for sources, extractors and OCR engines (K3).
- Core emits `kb.document.ingested` and `kb.source.synced`; workflows (`10-workflows.md`) get `kb.ingest` and `kb.search` steps (K3).

### Sources

- A source is a folder or a connector (`04-connectors.md`), a target space and a sync mode: Once, Watch (new and changed items; deletions at the source stay in the KB), Mirror (deletions remove the document) or Inbox (a folder; after ingest each file moves to `processed/` or a named folder).
- A source keeps a cursor (a time, an ETag, a mail UID) and compares content hashes, so a sync reprocesses only what changed. Polling follows the connectors' rules: backoff, and nothing polled until enabled.
- An Inbox file moves only after its blob is stored and its jobs finished; a failure leaves it where it was, with the error in Activity.
- K1 has local folders in Once and Watch. Issues and change request discussions from the project's connectors come in K3; mail over IMAP and Microsoft 365 (Teams channels per project, Outlook) in K4.

### Model runtime

- One runtime runs every model: `llama-server` from llama.cpp, a separate process per loaded model that the KB process starts on the first request, talks to over loopback on a free port with a random key only it knows, and stops after five minutes without a request. A crash or running out of memory there leaves yaa running; the next request starts it again.
- Nothing is bundled. `llama-server` and each model download from the Knowledge section when the user turns the capability on, by pinned release or revision and SHA-256, with the size shown first, into the KB's `models/` folder. A file takes its name only once its size and SHA-256 match; an archive unpacks with the system's `tar`. On Linux and Windows the Vulkan build is used, which carries the CPU backends too; on macOS the Metal build. Everything offered allows redistribution (`12-stack-packaging.md`).
- Embeddings: Qwen3-Embedding-0.6B (Apache 2.0; English, Dutch, French and many more), offered when the first folder is added. Reranker: Qwen3-Reranker-0.6B, opt-in, at Q8_0 from ggml-org's own GGUF (about 640 MB), served with `--reranking`; offered on the Search page beside the embedding model. Summaries: Qwen3.5-2B (Apache 2.0; 201 languages, no thinking by default) at Q4_K_M, about 1.3 GB, text only; Unsloth's GGUF pinned by revision and SHA-256. Opt-in.
- OCR: the candidates are LightOnOCR-2-1B (Q8_0 with its F16 projector, a community GGUF pinned by revision), PaddleOCR-VL-1.5 and Granite Docling 258M (both from their makers' GGUFs), all Apache 2.0. Until the bake-off decides, LightOnOCR-2-1B is offered, for its training on European languages and its Markdown answers.
- **Bake-off:** `pnpm --filter @yaa/kb bakeoff <folder> [models folder]` runs every candidate on a folder of page images, each beside a `.txt` of its text, and prints each model's mean character error rate (Levenshtein edits over the truth's length, white space runs as one) and median seconds per page, after a first untimed page that loads the model. Answers are kept in `<folder>/out/<model>/`.
- CPU is the baseline; Vulkan uses GPUs and AMD iGPUs without CUDA. On a machine with little memory, one model is loaded at a time.

### Knowledge section

Lands in: Knowledge base track, K1 at a basic level, completed in K2.

A section in the left rail (`01-ui-layout-theming.md`), from the built-in `knowledge` plugin over the plugin API's `kb` namespace, where the user sees and controls everything in the KB. It follows `docs/design/ui.md` and is built after a mockup in `docs/design/mockups/`.

Each view follows the mockup: a header bar with its title, a muted line and its actions, then a centred column of small headed groups on bordered cards. Search results follow `docs/design/mockups/Knowledge.png`, layout B ("Reading room"): one column of evidence in dense cards, each a one-line head (icon, title, where it is from, date) over its text cut to two lines; the selected card shows the whole passage with its neighbours dimmed.

- **Drawer:** Search, Facts, Inbox with its count, Activity, Models with how many are downloaded, Spaces (each with its document count and a lock when local only) and Sources (each folder with its space, which it opens). Its foot names the spaces agents never read. The models that change how search ranks (by meaning, and the reranker) are also offered above the search hints while they are not on.
- **Search:** the query (`/` focuses it), chips for the spaces to search, filter chips (any date, past 30 days or past year; then each kind, language and tag the searched spaces' documents have, with its count; kinds and languages only when there is more than one), then facts, then passages, each with highlighted terms, space, page and heading path. Up and Down move through the results, also from the search field; Enter opens one. A toggle in the header shows each passage's keyword rank, vector rank, fused score and rerank score.
- **Facts:** the active facts grouped by space, each with its first line, what it applies to and its review date. A fact opens for editing in its place: title, Markdown body, space, review date, the projects, paths and keywords it applies to, and tags; Ctrl Enter saves and Escape cancels. `n` adds one at the top.
- **Inbox:** facts agents proposed with `kb_remember`, to accept, edit in place or dismiss.
- **Space:** who reads it (for Work, a switch per project whose agents may), the folders that feed it (read again, or stop following and keep the documents), and its documents with type, title, source file, date and tags, newest first. The same filter chips sit above its documents, kept while a document is opened and left, cleared when another space is opened. Its list draws only the rows near the view and reads 200 more as it scrolls to their end; when the space changes, it reads again what it showed, up to 1,000.
- **Document:** tabs for its extracted content with page marks and tables drawn as tables, its passages as stored (heading path, pages, the context header embedded before the text, and whether the embedding model has its vector) and its processing history; beside them its details (title, date, tags, space) edited in place, saved when a field is left, its summary, language, suggested tags, where it came from and how many pages wait for an OCR model. A title the user sets is kept when the document is extracted again. A PDF or image can show its original instead of the details, at the page being read: the KB draws the page as it does for OCR (`kb.document.page`), the pane follows the last page mark scrolled past, and arrows turn its pages.
- **Ingest by hand:** drop files on a space, add files or a folder (once or kept in sync) from the space's header, paste text as a document, or add a fact from the palette or a key.
- **Actions:** run a failed document again, delete a document or fact (`Shift+D`), back from a document (`Backspace`). A blob goes once no document uses it. A document's row in a space and its passages in search have a context menu (`knowledge.document`): Open, Process again, Move to space… (which picks the space in the palette) and Delete. Process again and Move act on the open document from the palette too.
- **Activity:** the job queue by stage, what is running, and failed jobs with their error and a retry.
- **Models:** each model's size and state, download and remove, and for each space what reads its scans and what summarises it.
- **Space settings:** on the space's page. Under Access, a switch for whether agents may read it: off makes it local only. Under Processing: what reads its scans and what summarises it (Default, which names the downloaded model it stands for; Off; Your agent, which waits while the space is local only; or a downloaded model), its tag vocabulary, saved when the field is left, the tags suggested there with accept and dismiss, and how long it keeps documents added by hand. OCR follows the same choice: with it off, pages wait, and once a space picks a model its waiting pages are read.

### Without yaa

Lands in: Knowledge base track, K4.

- `yaa-kb`, a CLI over `@yaa/kb`: add a folder, sync, search, and `yaa-kb mcp`, an MCP server over stdio with the same tools for any MCP client. Grants come from a config file.
- **Background mode:** the engine runs as a user service started at login, so bots and syncs go on while yaa is closed. yaa connects to it over a socket only the user can open, and starts its own engine when none runs. One process writes a KB at a time.
- No sync between machines and no sharing (`docs/decisions/0012-no-team-sharing.md`).

### Bots

Lands in: Knowledge base track, K4.

- A bot is an agent with a grant, a scratch space, and sources or channels it reads and answers on, such as a Teams channel. A bot on a cloud model is a cloud reader (see Spaces and grants).
- A bot that reads untrusted input (mail, chat messages) gets either private spaces or a channel that sends out, never both without the user approving each message, since text in its input can steer it.
