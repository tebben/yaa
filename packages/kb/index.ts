export { chunkBlocks } from "./lib/chunk.ts";
export {
	describePrompt,
	detectLanguage,
	enrich,
	findDate,
	parseDescription,
	withDescription,
} from "./lib/enrich.ts";
export { extractHtml } from "./lib/extract/html.ts";
export { extractMarkdown } from "./lib/extract/markdown.ts";
export { fuseRanks } from "./lib/fuse.ts";
export {
	type KnowledgeBase,
	type KnowledgeBaseOptions,
	openKnowledgeBase,
} from "./lib/knowledge-base.ts";
export { type ModelCalls, unfenced } from "./lib/model-engine.ts";
export {
	EMBEDDING_MODEL,
	OCR_CANDIDATES,
	type OcrModel,
	runtimeFor,
} from "./lib/models/catalog.ts";
export { download } from "./lib/models/download.ts";
export {
	createModels,
	type Describer,
	type Embedder,
	type Models,
	type PageReader,
	type Reranker,
} from "./lib/models/models.ts";
export { characterErrorRate, docTagsBlocks, ocrBlocks } from "./lib/ocr.ts";
export { cropMarked, matchExpression, parseMarks } from "./lib/query.ts";
export { toInt8 } from "./lib/vectors.ts";
