// The languages the editor highlights with the app's TextMate grammars
// (@yaa/syntax). Monaco's other languages keep its own highlighting.
import { LineState, lineTokenizer } from "@yaa/syntax/line-tokenizer";
import { languages } from "monaco-editor/editor";
import { conf as html } from "monaco-editor/languages/definitions/html/html";
import { conf as javascript } from "monaco-editor/languages/definitions/javascript/javascript";
import { conf as typescript } from "monaco-editor/languages/definitions/typescript/typescript";

// Monaco's id and the grammar's name, for the languages Monaco knows.
const known: Record<string, string> = {
	c: "c",
	cpp: "cpp",
	csharp: "csharp",
	css: "css",
	dart: "dart",
	dockerfile: "dockerfile",
	go: "go",
	graphql: "graphql",
	hcl: "hcl",
	html: "html",
	ini: "ini",
	java: "java",
	javascript: "javascript",
	kotlin: "kotlin",
	less: "less",
	lua: "lua",
	markdown: "markdown",
	php: "php",
	powershell: "powershell",
	proto: "proto",
	python: "python",
	r: "r",
	ruby: "ruby",
	rust: "rust",
	scala: "scala",
	scss: "scss",
	shell: "bash",
	sql: "sql",
	swift: "swift",
	typescript: "typescript",
	xml: "xml",
	yaml: "yaml",
};

// Brackets and quotes that close themselves, with the language's comments.
const plain = (
	comments: languages.CommentRule,
): languages.LanguageConfiguration => {
	const pairs = [
		{ open: "{", close: "}" },
		{ open: "[", close: "]" },
		{ open: "(", close: ")" },
		{ open: '"', close: '"' },
	];
	return {
		comments,
		brackets: [
			["{", "}"],
			["[", "]"],
			["(", ")"],
		],
		autoClosingPairs: pairs,
		surroundingPairs: pairs,
	};
};

const hash = plain({ lineComment: "#" });

// HTML's, for markup that holds code, where a < or > alone is an operator and
// would show as a bracket without its pair.
const component: languages.LanguageConfiguration = {
	...html,
	brackets: [
		["<!--", "-->"],
		["{", "}"],
		["[", "]"],
		["(", ")"],
	],
};

// The languages Monaco lacks, each named as its grammar is. JSX is apart from
// JavaScript and TypeScript, whose grammars do not read it.
const added: (languages.ILanguageExtensionPoint & {
	conf: languages.LanguageConfiguration;
})[] = [
	{ id: "astro", extensions: [".astro"], conf: component },
	{
		id: "cmake",
		extensions: [".cmake"],
		filenames: ["CMakeLists.txt"],
		conf: hash,
	},
	{
		id: "dotenv",
		extensions: [".env"],
		filenamePatterns: [".env.*"],
		conf: hash,
	},
	{
		id: "haskell",
		extensions: [".hs"],
		conf: plain({ lineComment: "--", blockComment: ["{-", "-}"] }),
	},
	{ id: "jsx", extensions: [".jsx"], conf: javascript },
	{
		id: "make",
		extensions: [".mk"],
		filenames: ["Makefile", "makefile", "GNUmakefile"],
		conf: hash,
	},
	{
		id: "nginx",
		extensions: [".nginx"],
		filenames: ["nginx.conf"],
		conf: hash,
	},
	{
		id: "nix",
		extensions: [".nix"],
		conf: plain({ lineComment: "#", blockComment: ["/*", "*/"] }),
	},
	{
		id: "prisma",
		extensions: [".prisma"],
		conf: plain({ lineComment: "//" }),
	},
	{ id: "svelte", extensions: [".svelte"], conf: component },
	{ id: "toml", extensions: [".toml"], conf: hash },
	{ id: "tsx", extensions: [".tsx"], conf: typescript },
	{ id: "vue", extensions: [".vue"], conf: component },
	{
		id: "zig",
		extensions: [".zig"],
		conf: plain({ lineComment: "//" }),
	},
];

const tokensProvider = async (
	grammar: string,
): Promise<languages.TokensProvider> => {
	const { start, tokenize } = await lineTokenizer(grammar);
	return {
		getInitialState: () => start,
		tokenize: (line, state) => {
			// Monaco hands back the states it was given.
			if (!(state instanceof LineState)) {
				throw new Error("Not a state of this tokenizer");
			}
			const { tokens, end } = tokenize(line, state);
			return {
				tokens: tokens.map(({ startIndex, kind }) => ({
					startIndex,
					scopes: kind,
				})),
				endState: end,
			};
		},
	};
};

// The grammar that highlights a Monaco language, if one does.
export const grammarOf = (language: string): string | undefined =>
	known[language] ?? added.find(({ id }) => id === language)?.id;

// Run after Monaco's own languages are registered, whose highlighting these
// replace. A grammar loads when a file first needs it.
export const registerLanguages = () => {
	for (const { conf, ...language } of added) {
		languages.register(language);
		languages.setLanguageConfiguration(language.id, conf);
	}
	const grammars = [
		...Object.entries(known),
		...added.map(({ id }) => [id, id] as const),
	];
	for (const [id, grammar] of grammars) {
		languages.registerTokensProviderFactory(id, {
			create: () => tokensProvider(grammar),
		});
	}
};
