# Parser playground

![logo](assets/logo.svg)

A small made-up project that yaa's dev app opens, so there is something to try
features on. Break it as you like: `pnpm run dev --fresh` makes it again.

## What is in here

| Path | For trying |
| --- | --- |
| `src/App.svelte`, `src/lib/Counter.svelte` | Svelte highlighting and the editor |
| `src/lib/long.ts` | scrolling, sticky scroll, scroll marks, the split |
| `server/`, `config.toml`, `data/` | other languages |
| `docs/guide.md` | the Markdown read view and its outline |
| `assets/pixel.png` | a binary file |
| `assets/tree.png`, `assets/logo.svg` | images in the editor, and in a chat with the fake agent's `/images` |
| Fake agent's `/markdown` | chat code wrapping, syntax colours, line numbers and copying; long lines, indentation and an unlabelled block |

## Flow

```mermaid
flowchart LR
    Source --> Lexer --> Parser --> Tree
```

## Code

```ts
import { greet } from "./src/lib/greet.ts";

greet("yaa");
```

See the [guide](docs/guide.md), or the [greeting](src/lib/greet.ts).

- [x] Read this
- [ ] Break something
