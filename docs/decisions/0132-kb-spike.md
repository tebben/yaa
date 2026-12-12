# 0132 Knowledge base spike: SQLite in Electron, sqlite-vec, pdf.js

Status: decided, 2026-12-12. K0 spike for `docs/decisions/0131-knowledge-base.md`, run in Electron 45.5.0's Node (24.22.3, SQLite 3.54.1) with `ELECTRON_RUN_AS_NODE`, which is the runtime a `utilityProcess` gets. Linux x64. Scripts were throwaway and are not kept.

## Findings

- **FTS5 is built in.** `node:sqlite` created an FTS5 table with `tokenize='unicode61 remove_diacritics 2'`, and `cafe` matched `café`. `bm25()` ranks.
- **sqlite-vec loads.** `new DatabaseSync(path, { allowExtension: true })`, `enableLoadExtension(true)` and `loadExtension()` loaded `sqlite-vec` 0.1.9 (MIT or Apache 2.0) from its `sqlite-vec-linux-x64` package. A `vec0` table with `int8[...]` columns took `vec_int8()` blobs from an `Int8Array` and answered a `match ... and k = n` query. The Linux `vec0.so` is 160 KB and needs glibc 2.14. It is a SQLite extension, not an N-API module, so it is loaded by path: packaged, it must sit outside the asar archive, as ripgrep does.
- **Keyword search is fast enough without help.** 300,000 synthetic chunks of 80 words over a 30,000-word vocabulary indexed in 16.5 s in one transaction (in memory); two-word queries for the top 50 by BM25 took 0.4 ms at p50 and 5.8 ms at p95. A million chunks was not measured.
- **pdf.js reads text with positions in Node.** `pdfjs-dist` 6.5.438 (Apache 2.0, the `legacy` build) gave each text item its string, x and y, and its height, which is the font size, so headings can be told from body text. A two-page PDF opened and read in 93 ms. Without `standardFontDataUrl` it warns for the standard 14 fonts and still returns the text. The package is 38 MB unpacked, most of it builds the KB process does not load.
- **Not measured:** `llama-server` with Qwen3-Embedding-0.6B (chunks per second, memory, download size). The spike's network could not reach Hugging Face. It is measured when the model runtime is built (K1 step 4).

## Decision

- The KB opens `kb.db` with `node:sqlite` and loads sqlite-vec from the `sqlite-vec` package by `getLoadablePath()`. Packaging unpacks the platform package from the asar archive. Rejected: better-sqlite3, which `0019-native-modules-node-sqlite.md` already rejected for the app's database.
- FTS5 uses the `unicode61` tokenizer with `remove_diacritics 2`, which suits English, Dutch and French without a stemmer per language.
- PDFs are read with `pdfjs-dist`'s legacy build in the KB process; the bundle keeps only what that build loads.
- Keyword search needs no model, so K1 builds it first, and the vectors join when the model runtime lands.

## Consequences

The `@yaa/kb` package depends on `sqlite-vec` and `pdfjs-dist`. The release job's glibc check covers `vec0.so`. The embedding throughput and memory figures, and so the default batch size, wait for the model runtime step.
