# Svelte rules

Source: `docs/spec/13-repo-conventions.md`. Follow the `svelte-core-bestpractices` skill and run the `svelte-code-writer` autofixer (or the Svelte MCP) on every `.svelte` and `.svelte.ts` file you touch.

## Three layers
- `.svelte`: markup, wiring and style hooks only.
- `.svelte.ts`: controllers. Reactive state, derived values and actions; they talk to the typed client from `contracts`. Export a factory or an object with getters and named methods, never reassigned state.
- `.ts`: pure logic, no runes, no Svelte imports. Tested without Svelte.

## Components
- The composition root creates the controller and hands slices to children. Leaf components are presentational: props in, callbacks out.
- No component imports the transport (the `MessagePort` to the core) or the client; only controllers do.
- Use `ui` primitives, never Bits UI directly. Every colour and spacing value is a token. Icons from `@lucide/svelte`.
- Compose with snippets and `children`. Context only for app-wide things, never to skip passing a prop one level.
- Extract on the second use, to `ui` or the feature folder. No speculative generalisation.
- A feature folder exposes itself through `index.ts`, which may export its components.
- Never attach local navigation `keydown` handlers or check `document.activeElement instanceof HTMLInputElement / HTMLTextAreaElement`; use generic container navigation (`navPrimary`, `navScroll`, `navRow`, `navColumn`) and `isTextEntry`/`isTextField` from `@yaa/ui/focus`.
- Text that names a control sits in the control, in its `<label>`, or in its list row (`.yaa-row` or `navRow`, with `navPrimary` on the control), so a flash jump to the text lands on the control.

## Size
A `.svelte` file over about 150 lines, or a `<script>` over about 40, is a prompt to split. `lint:svelte-size` warns at those, and fails a file over 300 lines.

## What the checks enforce
| Rule | Check |
| --- | --- |
| Components never import the transport client | `lint:boundaries`, `svelte-no-transport` |
| Pure `.ts` never imports `.svelte` | `lint:boundaries`, `pure-ts-no-svelte` |
| Size trigger | `lint:svelte-size` (warning; fails over 300 lines) |
| Types in `.svelte` | `svelte-check` in `typecheck` |
| No `any`, no `!`, unexplained suppressions | Biome in `lint`, inside `.svelte` too |
| No Bits UI outside `packages/ui` | `lint` (Biome `noRestrictedImports`) |
| No colour literals in `.svelte`, `.svelte.ts` and `.css` | `check:tokens` |
| No `document.activeElement instanceof` input checks or navigation `keydown` handlers | `check:keys` |
| Thin markup, snippets, spacing from tokens | review only |

## Biome and Svelte
Biome 2.6 runs with `html.experimentalFullSupportEnabled`, so it parses the whole `.svelte` file: it lints the script with markup usage in view and formats markup and script (style formatting not checked). Without the flag it lints only the script and reports variables used only in markup as unused. The flag is experimental: if it formats a file badly, report it and exclude that file in `biome.json` with a reason rather than reformatting by hand.
