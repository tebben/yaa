import {
	CircleDot,
	File,
	FileCode,
	FileImage,
	FileText,
	GitPullRequest,
	Globe,
	MessagesSquare,
} from "@lucide/svelte";
import type { KbDocument } from "@yaa/contracts/kb";
import { codeLanguage } from "../table.ts";

// The icon a document shows beside its name, and its colour: PDFs red,
// Markdown and text blue, code cyan, images purple, web pages orange, pull
// requests green.
export const kindIcon = (document: Pick<KbDocument, "kind" | "fileName">) => {
	switch (document.kind) {
		case "pdf":
			return { icon: FileText, tone: "var(--color-tone-red)" };
		case "markdown":
			return { icon: FileText, tone: "var(--color-tone-blue)" };
		case "text":
			return codeLanguage(document.fileName) === undefined
				? { icon: FileText, tone: "var(--color-tone-blue)" }
				: { icon: FileCode, tone: "var(--color-tone-cyan)" };
		case "image":
			return { icon: FileImage, tone: "var(--color-tone-purple)" };
		case "html":
			return { icon: Globe, tone: "var(--color-tone-orange)" };
		case "issue":
			return { icon: CircleDot, tone: "var(--color-tone-purple)" };
		case "request":
			return { icon: GitPullRequest, tone: "var(--color-tone-green)" };
		case "message":
			return { icon: MessagesSquare, tone: "var(--color-tone-blue)" };
		case "file":
			return { icon: File, tone: "var(--color-tone-blue)" };
	}
};
