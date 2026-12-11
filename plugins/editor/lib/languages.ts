// The languages the editor knows: which of the app's TextMate grammars
// (@yaa/syntax) highlights a file, and how its comments and brackets are
// written, for toggling a comment and closing a bracket.

export type Language = {
	// The grammar's name, also the name of a fenced code block's language.
	id: string;
	line?: string;
	block?: readonly [string, string];
	// What closes itself when typed. Without it: brackets and quotes.
	closes?: readonly string[];
};

const PAIRS = ["(", "[", "{", "'", '"'] as const;
const slashes = { line: "//", block: ["/*", "*/"] } as const;
const hash = { line: "#" } as const;
const markup = { block: ["<!--", "-->"], closes: [...PAIRS, "<"] } as const;
const script = { ...slashes, closes: [...PAIRS, "`"] } as const;

const languages: readonly Language[] = [
	{ id: "astro", ...markup },
	{ id: "bash", ...hash, closes: [...PAIRS, "`"] },
	{ id: "c", ...slashes },
	{ id: "cmake", ...hash },
	{ id: "cpp", ...slashes },
	{ id: "csharp", ...slashes },
	{ id: "css", block: ["/*", "*/"] },
	{ id: "dart", ...slashes },
	{ id: "diff" },
	{ id: "dockerfile", ...hash },
	{ id: "dotenv", ...hash },
	{ id: "go", ...slashes, closes: [...PAIRS, "`"] },
	{ id: "graphql", ...hash },
	{ id: "haskell", line: "--", block: ["{-", "-}"] },
	{ id: "hcl", ...hash, block: ["/*", "*/"] },
	{ id: "html", ...markup },
	{ id: "ini", line: ";" },
	{ id: "java", ...slashes },
	{ id: "javascript", ...script },
	{ id: "json" },
	{ id: "jsonc", ...slashes },
	{ id: "jsx", ...script },
	{ id: "kotlin", ...slashes },
	{ id: "less", ...slashes },
	{ id: "lua", line: "--", block: ["--[[", "]]"] },
	{ id: "make", ...hash },
	{ id: "markdown", block: ["<!--", "-->"], closes: [...PAIRS, "`"] },
	{ id: "nginx", ...hash },
	{ id: "nix", ...hash, block: ["/*", "*/"] },
	{ id: "php", ...slashes },
	{ id: "powershell", ...hash, block: ["<#", "#>"] },
	{ id: "prisma", line: "//" },
	{ id: "proto", ...slashes },
	{ id: "python", ...hash },
	{ id: "r", ...hash },
	{ id: "ruby", ...hash },
	{ id: "rust", ...slashes, closes: ["(", "[", "{", '"'] },
	{ id: "scala", ...slashes },
	{ id: "scss", ...slashes },
	{ id: "sql", line: "--", block: ["/*", "*/"] },
	{ id: "svelte", ...markup },
	{ id: "swift", ...slashes },
	{ id: "toml", ...hash },
	{ id: "tsx", ...script },
	{ id: "typescript", ...script },
	{ id: "vue", ...markup },
	{ id: "xml", ...markup },
	{ id: "yaml", ...hash },
	{ id: "zig", line: "//" },
];

// A file's language by its whole name, and by what follows its last dot.
const names: Record<string, string> = {
	"CMakeLists.txt": "cmake",
	Dockerfile: "dockerfile",
	Containerfile: "dockerfile",
	Makefile: "make",
	makefile: "make",
	GNUmakefile: "make",
	"nginx.conf": "nginx",
	".bashrc": "bash",
	".bash_profile": "bash",
	".zshrc": "bash",
	".profile": "bash",
	".gitconfig": "ini",
	".editorconfig": "ini",
	".npmrc": "ini",
	".env": "dotenv",
	Gemfile: "ruby",
	Rakefile: "ruby",
	"tsconfig.json": "jsonc",
	"jsconfig.json": "jsonc",
};

const extensions: Record<string, string> = {
	astro: "astro",
	sh: "bash",
	bash: "bash",
	zsh: "bash",
	c: "c",
	h: "c",
	cmake: "cmake",
	cpp: "cpp",
	cc: "cpp",
	cxx: "cpp",
	hpp: "cpp",
	hh: "cpp",
	hxx: "cpp",
	cs: "csharp",
	css: "css",
	dart: "dart",
	diff: "diff",
	patch: "diff",
	dockerfile: "dockerfile",
	env: "dotenv",
	go: "go",
	graphql: "graphql",
	gql: "graphql",
	hs: "haskell",
	hcl: "hcl",
	tf: "hcl",
	tfvars: "hcl",
	html: "html",
	htm: "html",
	ini: "ini",
	cfg: "ini",
	conf: "ini",
	properties: "ini",
	java: "java",
	js: "javascript",
	mjs: "javascript",
	cjs: "javascript",
	json: "json",
	jsonc: "jsonc",
	json5: "jsonc",
	jsx: "jsx",
	kt: "kotlin",
	kts: "kotlin",
	less: "less",
	lua: "lua",
	mk: "make",
	md: "markdown",
	markdown: "markdown",
	mdx: "markdown",
	nginx: "nginx",
	nix: "nix",
	php: "php",
	ps1: "powershell",
	psm1: "powershell",
	prisma: "prisma",
	proto: "proto",
	py: "python",
	pyi: "python",
	r: "r",
	rb: "ruby",
	rs: "rust",
	scala: "scala",
	sc: "scala",
	scss: "scss",
	sql: "sql",
	svelte: "svelte",
	swift: "swift",
	toml: "toml",
	tsx: "tsx",
	ts: "typescript",
	mts: "typescript",
	cts: "typescript",
	vue: "vue",
	xml: "xml",
	svg: "xml",
	xsd: "xml",
	xsl: "xml",
	plist: "xml",
	yaml: "yaml",
	yml: "yaml",
	zig: "zig",
};

const byId = new Map(languages.map((language) => [language.id, language]));

// The language of the file at a path, undefined for one the editor shows as
// plain text.
export const languageOf = (path: string): Language | undefined => {
	const name = path.slice(path.lastIndexOf("/") + 1);
	// `.env.local` and its like.
	const id =
		names[name] ??
		(name.startsWith(".env.") ? "dotenv" : undefined) ??
		extensions[name.slice(name.lastIndexOf(".") + 1).toLowerCase()];
	return id === undefined ? undefined : byId.get(id);
};

// What a language closes by itself when its opening half is typed.
export const closing = (language: Language | undefined): readonly string[] =>
	language?.closes ?? PAIRS;
