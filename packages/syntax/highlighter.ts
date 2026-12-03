// The Shiki highlighter with the app's grammars.
import {
	createHighlighterCore,
	type HighlighterCore,
	type ThemedToken,
} from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
import astro from "shiki/langs/astro.mjs";
import bash from "shiki/langs/bash.mjs";
import c from "shiki/langs/c.mjs";
import cmake from "shiki/langs/cmake.mjs";
import cpp from "shiki/langs/cpp.mjs";
import csharp from "shiki/langs/csharp.mjs";
import css from "shiki/langs/css.mjs";
import dart from "shiki/langs/dart.mjs";
import diff from "shiki/langs/diff.mjs";
import dockerfile from "shiki/langs/dockerfile.mjs";
import dotenv from "shiki/langs/dotenv.mjs";
import go from "shiki/langs/go.mjs";
import graphql from "shiki/langs/graphql.mjs";
import haskell from "shiki/langs/haskell.mjs";
import hcl from "shiki/langs/hcl.mjs";
import html from "shiki/langs/html.mjs";
import ini from "shiki/langs/ini.mjs";
import java from "shiki/langs/java.mjs";
import javascript from "shiki/langs/javascript.mjs";
import json from "shiki/langs/json.mjs";
import jsonc from "shiki/langs/jsonc.mjs";
import jsx from "shiki/langs/jsx.mjs";
import kotlin from "shiki/langs/kotlin.mjs";
import less from "shiki/langs/less.mjs";
import lua from "shiki/langs/lua.mjs";
import make from "shiki/langs/make.mjs";
import markdown from "shiki/langs/markdown.mjs";
import nginx from "shiki/langs/nginx.mjs";
import nix from "shiki/langs/nix.mjs";
import php from "shiki/langs/php.mjs";
import powershell from "shiki/langs/powershell.mjs";
import prisma from "shiki/langs/prisma.mjs";
import proto from "shiki/langs/proto.mjs";
import python from "shiki/langs/python.mjs";
import r from "shiki/langs/r.mjs";
import ruby from "shiki/langs/ruby.mjs";
import rust from "shiki/langs/rust.mjs";
import scala from "shiki/langs/scala.mjs";
import scss from "shiki/langs/scss.mjs";
import sql from "shiki/langs/sql.mjs";
import svelte from "shiki/langs/svelte.mjs";
import swift from "shiki/langs/swift.mjs";
import toml from "shiki/langs/toml.mjs";
import tsx from "shiki/langs/tsx.mjs";
import typescript from "shiki/langs/typescript.mjs";
import vue from "shiki/langs/vue.mjs";
import xml from "shiki/langs/xml.mjs";
import yaml from "shiki/langs/yaml.mjs";
import zig from "shiki/langs/zig.mjs";
import { kindColors, kindScopes, kinds } from "./token-kind.ts";

export const THEME = "yaa";

const grammars = [
	astro,
	bash,
	c,
	cmake,
	cpp,
	csharp,
	css,
	dart,
	diff,
	dockerfile,
	dotenv,
	go,
	graphql,
	haskell,
	hcl,
	html,
	ini,
	java,
	javascript,
	json,
	jsonc,
	jsx,
	kotlin,
	less,
	lua,
	make,
	markdown,
	nginx,
	nix,
	php,
	powershell,
	prisma,
	proto,
	python,
	r,
	ruby,
	rust,
	scala,
	scss,
	sql,
	svelte,
	swift,
	toml,
	tsx,
	typescript,
	vue,
	xml,
	yaml,
	zig,
];

// Colours come out as CSS variables of the app's tokens.
const colour = (token: string) => `var(--color-${token})`;

const create = () =>
	createHighlighterCore({
		themes: [
			{
				name: THEME,
				type: "dark",
				colors: {
					"editor.foreground": colour(kindColors.text),
					"editor.background": colour("surface"),
				},
				tokenColors: kinds.map((kind) => ({
					scope: [...kindScopes[kind]],
					settings: { foreground: colour(kindColors[kind]) },
				})),
			},
		],
		langs: grammars,
		// The WebAssembly engine would need the page to compile WebAssembly,
		// which the CSP does not allow.
		engine: createJavaScriptRegexEngine(),
	});

// Made when first asked for, as are its grammars' patterns.
let highlighter: Promise<HighlighterCore> | undefined;

export const loadHighlighter = (): Promise<HighlighterCore> => {
	highlighter ??= create();
	return highlighter;
};

export type CodeLines = ThemedToken[][];

const CACHED_BLOCKS = 200;
const LONGEST_BLOCK = 50_000;
const blockCache = new Map<string, Promise<CodeLines | undefined>>();

const tokenizeBlock = async (
	code: string,
	language: string,
): Promise<CodeLines | undefined> => {
	if (language === "") return undefined;
	const shiki = await loadHighlighter();
	if (!shiki.getLoadedLanguages().includes(language)) return undefined;
	return shiki.codeToTokensBase(code, { lang: language, theme: THEME });
};

// Highlights a code block into themed token lines; returns undefined for
// unknown languages or oversized blocks so callers fall back to plain text.
export const highlightCode = (
	code: string,
	language: string,
): Promise<CodeLines | undefined> => {
	if (code.length > LONGEST_BLOCK) return Promise.resolve(undefined);
	const lang = language.split(/\s/)[0]?.toLowerCase() ?? "";
	if (lang === "") return Promise.resolve(undefined);
	const key = `${lang}\n${code}`;
	let lines = blockCache.get(key);
	if (lines === undefined) {
		lines = tokenizeBlock(code, lang);
		blockCache.set(key, lines);
		const [oldest] = blockCache.keys();
		if (blockCache.size > CACHED_BLOCKS && oldest !== undefined) {
			blockCache.delete(oldest);
		}
	}
	return lines;
};
