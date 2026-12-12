export { chunkBlocks } from "./lib/chunk.ts";
export { extractHtml } from "./lib/extract/html.ts";
export { extractMarkdown } from "./lib/extract/markdown.ts";
export {
	type KnowledgeBase,
	type KnowledgeBaseOptions,
	openKnowledgeBase,
} from "./lib/knowledge-base.ts";
export { cropMarked, matchExpression, parseMarks } from "./lib/query.ts";
