import { parseArgs } from "node:util";

// What yaa-kb is asked to do (docs/spec/16-knowledge-base.md, Without yaa).
export type KbCommand =
	| { kind: "help" }
	| { kind: "status" }
	| { kind: "spaces" }
	| {
			kind: "search";
			query: string;
			spaces: string[];
			limit: number;
			json: boolean;
	  }
	| { kind: "get"; document: number; page: number | null }
	| { kind: "add"; paths: string[]; space: string; watch: boolean }
	| { kind: "sources" }
	| { kind: "sync"; source: number }
	| { kind: "mcp" };

export const USAGE = `yaa-kb: yaa's knowledge base from the command line

  yaa-kb status                         whether yaa's core runs
  yaa-kb spaces                         the spaces, with their documents
  yaa-kb search <words> [--space <id>]… [--limit <n>] [--json]
  yaa-kb get <document> [--page <n>]    a document's text
  yaa-kb add <file or folder>… --space <id> [--watch]
                                        files once; a folder once, or kept in sync
  yaa-kb sources                        what the spaces follow
  yaa-kb sync <source>                  reads a source again
  yaa-kb mcp                            an MCP server on stdio, for MCP clients

It talks to yaa's core, and starts it without a window when it does not run.
The MCP server reads only the spaces you let yaa-kb read on their pages in
yaa's Knowledge section, never a local-only one.`;

const whole = (value: string, what: string): number => {
	const number = Number(value);
	if (!Number.isInteger(number) || number < 1) {
		throw new Error(`${what} is a whole number, not "${value}"`);
	}
	return number;
};

// Reads the command line; throws, saying what is wrong, at one it cannot.
export const parseCommand = (argv: readonly string[]): KbCommand => {
	const [name, ...rest] = argv;
	const { values, positionals } = parseArgs({
		args: rest,
		allowPositionals: true,
		options: {
			space: { type: "string", multiple: true },
			limit: { type: "string" },
			page: { type: "string" },
			json: { type: "boolean" },
			watch: { type: "boolean" },
		},
	});
	const spaces = values.space ?? [];
	switch (name) {
		case undefined:
		case "help":
		case "--help":
		case "-h":
			return { kind: "help" };
		case "status":
		case "spaces":
		case "sources":
		case "mcp":
			return { kind: name };
		case "search": {
			const query = positionals.join(" ").trim();
			if (query === "")
				throw new Error("Search for what? yaa-kb search <words>");
			return {
				kind: "search",
				query,
				spaces,
				limit: values.limit === undefined ? 8 : whole(values.limit, "--limit"),
				json: values.json === true,
			};
		}
		case "get": {
			const [document] = positionals;
			if (document === undefined) throw new Error("yaa-kb get <document>");
			return {
				kind: "get",
				document: whole(document, "The document"),
				page: values.page === undefined ? null : whole(values.page, "--page"),
			};
		}
		case "add": {
			const [space, ...more] = spaces;
			if (space === undefined || more.length > 0) {
				throw new Error("Name one space to add to: --space <id>");
			}
			if (positionals.length === 0) {
				throw new Error("yaa-kb add <file or folder>… --space <id>");
			}
			return {
				kind: "add",
				paths: positionals,
				space,
				watch: values.watch === true,
			};
		}
		case "sync": {
			const [source] = positionals;
			if (source === undefined) throw new Error("yaa-kb sync <source>");
			return { kind: "sync", source: whole(source, "The source") };
		}
		default:
			throw new Error(
				`yaa-kb has no command "${name}". yaa-kb help lists them.`,
			);
	}
};
