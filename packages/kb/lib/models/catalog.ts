// What the KB downloads to run models, pinned by version and SHA-256
// (docs/spec/16-knowledge-base.md, Model runtime). Nothing here is bundled;
// all of it allows redistribution.

export type Artifact = {
	url: string;
	sha256: string;
	bytes: number;
	// Its name in the models folder: a file, or the folder it unpacks into.
	name: string;
	// An archive unpacks, with `tar`, into a folder of that name.
	archive: boolean;
};

export type Runtime = Artifact & {
	// The server program, relative to the folder it unpacks into.
	program: string;
};

const LLAMA_CPP = "b12939";

const llamaCpp = (
	asset: string,
	sha256: string,
	bytes: number,
	program: string,
): Runtime => ({
	url: `https://github.com/ggml-org/llama.cpp/releases/download/${LLAMA_CPP}/llama-${LLAMA_CPP}-bin-${asset}`,
	sha256,
	bytes,
	name: `llama.cpp-${LLAMA_CPP}`,
	archive: true,
	program,
});

// llama.cpp's `llama-server` (MIT). The Vulkan builds carry the CPU backends
// too, so one build serves machines with and without a GPU; the macOS builds
// use Metal.
const RUNTIMES: Record<string, Runtime> = {
	"linux-x64": llamaCpp(
		"ubuntu-vulkan-x64.tar.gz",
		"059d59e6debfc0888d2784d99413688fc5d7f2cbf1f51077b2523f9264d8a447",
		36_022_718,
		`llama-${LLAMA_CPP}/llama-server`,
	),
	"win32-x64": llamaCpp(
		"win-vulkan-x64.zip",
		"c12b1deb323c3ec7158d6c16184fcd701b7da2ec5ad1c7d929c50931d3c14edf",
		38_115_951,
		"llama-server.exe",
	),
	"darwin-arm64": llamaCpp(
		"macos-arm64.tar.gz",
		"040040768b96fb282c6529b8df45d4b09e63bfb94e895d550c2ef1bf3143a917",
		17_064_534,
		`llama-${LLAMA_CPP}/llama-server`,
	),
	"darwin-x64": llamaCpp(
		"macos-x64.tar.gz",
		"d498bccf0c597adfda09a1c32b546c52ec5015dda067ccbf867169d206b60c63",
		12_777_238,
		`llama-${LLAMA_CPP}/llama-server`,
	),
};

export const runtimeFor = (platform: string, arch: string) => {
	const runtime = RUNTIMES[`${platform}-${arch}`];
	if (runtime === undefined) {
		throw new Error(`No model runtime for ${platform} ${arch}`);
	}
	return runtime;
};

const huggingFace = (
	repo: string,
	revision: string,
	name: string,
	sha256: string,
	bytes: number,
): Artifact => ({
	url: `https://huggingface.co/${repo}/resolve/${revision}/${name}`,
	sha256,
	bytes,
	// Named by repository too, since a projector's name is often generic.
	name: `${repo.replace("/", "--")}--${name}`,
	archive: false,
});

// Where a model's files are on disk.
export type ModelPaths = { weights: string; projector: string | null };

// A model the KB can download and serve with llama-server: its weights, a
// vision model's projector, and the arguments that load them.
export type ModelSpec = {
	id: string;
	name: string;
	purpose: "embedding" | "ocr" | "text" | "rerank";
	licence: string;
	weights: Artifact;
	projector: Artifact | null;
	args(paths: ModelPaths): string[];
};

export type EmbeddingModel = ModelSpec & {
	purpose: "embedding";
	dimensions: number;
	// Prepended to a query, not to a passage: the model was trained so.
	queryPrefix: string;
};

// What an OCR model is asked with each page, and what it answers in.
export type OcrModel = ModelSpec & {
	purpose: "ocr";
	prompt: string | null;
	output: "markdown" | "text" | "doctags";
};

// A model that writes text: it summarises documents for enrichment.
export type TextModel = ModelSpec & { purpose: "text" };

const QWEN3_EMBEDDING = "370f27d7550e0def9b39c1f16d3fbaa13aa67728";

// Qwen3-Embedding-0.6B, multilingual, at 8-bit.
export const EMBEDDING_MODEL: EmbeddingModel = {
	id: "qwen3-embedding-0.6b",
	name: "Qwen3-Embedding-0.6B",
	purpose: "embedding",
	licence: "Apache-2.0",
	weights: huggingFace(
		"Qwen/Qwen3-Embedding-0.6B-GGUF",
		QWEN3_EMBEDDING,
		"Qwen3-Embedding-0.6B-Q8_0.gguf",
		"06507c7b42688469c4e7298b0a1e16deff06caf291cf0a5b278c308249c3e439",
		639_150_592,
	),
	projector: null,
	dimensions: 1024,
	queryPrefix:
		"Instruct: Given a search query, retrieve relevant passages that answer the query\nQuery:",
	// Four slots of 2048 tokens; a chunk is at most about 800.
	args: ({ weights }) => [
		"--model",
		weights,
		"--embedding",
		"--pooling",
		"last",
		"--ctx-size",
		"8192",
		"--parallel",
		"4",
		"--batch-size",
		"2048",
		"--ubatch-size",
		"2048",
	],
};

// A vision model with its projector, one page at a time.
const visionArgs = ({ weights, projector }: ModelPaths) => [
	"--model",
	weights,
	...(projector === null ? [] : ["--mmproj", projector]),
	"--ctx-size",
	"8192",
	"--parallel",
	"1",
];

// The OCR candidates of the bake-off (docs/decisions/open-questions.md).
// LightOnOCR-2-1B, trained on European languages and answering in
// Markdown, is offered until the bake-off picks the default; its GGUF is a
// community conversion, pinned by revision and SHA-256.
export const LIGHTON_OCR: OcrModel = {
	id: "lightonocr-2-1b",
	name: "LightOnOCR-2-1B",
	purpose: "ocr",
	licence: "Apache-2.0",
	weights: huggingFace(
		"noctrex/LightOnOCR-2-1B-GGUF",
		"2c5eb6009ccfc10d7b12e99783d09b63a722405e",
		"LightOnOCR-2-1B-Q8_0.gguf",
		"062cc44af0b922f016b1f73672389087494a893a4cc6f716b672f5c45ffbf000",
		639_443_680,
	),
	projector: huggingFace(
		"noctrex/LightOnOCR-2-1B-GGUF",
		"2c5eb6009ccfc10d7b12e99783d09b63a722405e",
		"mmproj-F16.gguf",
		"b016fb4fcfdefb61e128ddea069b1b3b1dec9d8a5f572bd1418189a37f4af2cb",
		819_313_024,
	),
	args: visionArgs,
	prompt: null,
	output: "markdown",
};

// PaddleOCR-VL 1.5 (0.9B), from PaddlePaddle's own GGUF.
export const PADDLE_OCR: OcrModel = {
	id: "paddleocr-vl-1.5",
	name: "PaddleOCR-VL-1.5",
	purpose: "ocr",
	licence: "Apache-2.0",
	weights: huggingFace(
		"PaddlePaddle/PaddleOCR-VL-1.5-GGUF",
		"cc977c16989848c264d813ec1705cb181b7a21ee",
		"PaddleOCR-VL-1.5.gguf",
		"299051d54faa065abc505cc39b8383ea338fd3020c775ea3e0ba514a7022328c",
		935_768_992,
	),
	projector: huggingFace(
		"PaddlePaddle/PaddleOCR-VL-1.5-GGUF",
		"cc977c16989848c264d813ec1705cb181b7a21ee",
		"PaddleOCR-VL-1.5-mmproj.gguf",
		"e7f1a72400fba517046f90d964e2fa0f4dac7781ee3b1bc5d2022f5f8cecbd87",
		881_770_496,
	),
	args: visionArgs,
	prompt: "OCR:",
	output: "text",
};

// Granite Docling 258M, from IBM's own GGUF; it answers in DocTags.
export const GRANITE_DOCLING: OcrModel = {
	id: "granite-docling-258m",
	name: "Granite Docling 258M",
	purpose: "ocr",
	licence: "Apache-2.0",
	weights: huggingFace(
		"ibm-granite/granite-docling-258M-GGUF",
		"e1e344cb19bae46a1d5edb4f04a27ebe0c268f72",
		"granite-docling-258M-BF16.gguf",
		"fba182dea1c3adccbf2c5c22971fa7d4479587d83b20607405df1710a3683723",
		331_641_120,
	),
	projector: huggingFace(
		"ibm-granite/granite-docling-258M-GGUF",
		"e1e344cb19bae46a1d5edb4f04a27ebe0c268f72",
		"mmproj-model-f16.gguf",
		"4b7b2c4ed3162bd9cb323668c188e2324838b8f8ca4f3f9767f16c4c600d43ad",
		190_031_712,
	),
	args: visionArgs,
	prompt: "Convert this page to docling.",
	output: "doctags",
};

export const OCR_CANDIDATES: readonly OcrModel[] = [
	LIGHTON_OCR,
	PADDLE_OCR,
	GRANITE_DOCLING,
];

// Qwen3.5-2B (201 languages, non-thinking by default) at 4-bit, to run on
// a CPU; text only, so without its vision projector. Unsloth's GGUF, pinned
// by revision and SHA-256.
export const SUMMARY_MODEL: TextModel = {
	id: "qwen3.5-2b",
	name: "Qwen3.5-2B",
	purpose: "text",
	licence: "Apache-2.0",
	weights: huggingFace(
		"unsloth/Qwen3.5-2B-GGUF",
		"f6d5376be1edb4d416d56da11e5397a961aca8ae",
		"Qwen3.5-2B-Q4_K_M.gguf",
		"aaf42c8b7c3cab2bf3d69c355048d4a0ee9973d48f16c731c0520ee914699223",
		1_280_835_840,
	),
	projector: null,
	args: ({ weights }) => [
		"--model",
		weights,
		"--ctx-size",
		"8192",
		"--parallel",
		"1",
	],
};

// A model that scores how well each passage answers a query.
export type RerankModel = ModelSpec & { purpose: "rerank" };

// Qwen3-Reranker-0.6B (multilingual) at 8-bit, from ggml-org's own GGUF,
// pinned by revision and SHA-256.
export const RERANK_MODEL: RerankModel = {
	id: "qwen3-reranker-0.6b",
	name: "Qwen3-Reranker-0.6B",
	purpose: "rerank",
	licence: "Apache-2.0",
	weights: huggingFace(
		"ggml-org/Qwen3-Reranker-0.6B-Q8_0-GGUF",
		"a02f48bb4f057028298c21fa033da2b30d7742d5",
		"qwen3-reranker-0.6b-q8_0.gguf",
		"22c9979ce4fbcdc5acdc310c6641c32797eff1aa980b8f7a2db8a8ea23429a48",
		639_153_184,
	),
	projector: null,
	// Four slots of 2048 tokens, as for embeddings: a query and a passage.
	args: ({ weights }) => [
		"--model",
		weights,
		"--reranking",
		"--ctx-size",
		"8192",
		"--parallel",
		"4",
		"--batch-size",
		"2048",
		"--ubatch-size",
		"2048",
	],
};

export type OfferedModel = EmbeddingModel | OcrModel | TextModel | RerankModel;

// What the Knowledge section offers.
export const OFFERED: readonly OfferedModel[] = [
	EMBEDDING_MODEL,
	LIGHTON_OCR,
	SUMMARY_MODEL,
	RERANK_MODEL,
];
