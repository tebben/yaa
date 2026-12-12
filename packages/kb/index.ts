export { chunkBlocks } from "./lib/chunk.ts";
export { extractHtml } from "./lib/extract/html.ts";
export { extractMarkdown } from "./lib/extract/markdown.ts";
export { fuseRanks } from "./lib/fuse.ts";
export {
	type KnowledgeBase,
	type KnowledgeBaseOptions,
	openKnowledgeBase,
} from "./lib/knowledge-base.ts";
export { EMBEDDING_MODEL, runtimeFor } from "./lib/models/catalog.ts";
export { download } from "./lib/models/download.ts";
export {
	createModels,
	type Embedder,
	type Models,
} from "./lib/models/models.ts";
export { cropMarked, matchExpression, parseMarks } from "./lib/query.ts";
export { toInt8 } from "./lib/vectors.ts";
