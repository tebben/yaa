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

export type EmbeddingModel = {
	id: string;
	name: string;
	file: Artifact;
	dimensions: number;
	// Prepended to a query, not to a passage: the model was trained so.
	queryPrefix: string;
	// llama-server's arguments for it.
	args: readonly string[];
};

const QWEN3_EMBEDDING = "370f27d7550e0def9b39c1f16d3fbaa13aa67728";

// Qwen3-Embedding-0.6B (Apache 2.0), multilingual, at 8-bit.
export const EMBEDDING_MODEL: EmbeddingModel = {
	id: "qwen3-embedding-0.6b",
	name: "Qwen3-Embedding-0.6B",
	file: {
		url: `https://huggingface.co/Qwen/Qwen3-Embedding-0.6B-GGUF/resolve/${QWEN3_EMBEDDING}/Qwen3-Embedding-0.6B-Q8_0.gguf`,
		sha256: "06507c7b42688469c4e7298b0a1e16deff06caf291cf0a5b278c308249c3e439",
		bytes: 639_150_592,
		name: "Qwen3-Embedding-0.6B-Q8_0.gguf",
		archive: false,
	},
	dimensions: 1024,
	queryPrefix:
		"Instruct: Given a search query, retrieve relevant passages that answer the query\nQuery:",
	// Four slots of 2048 tokens; a chunk is at most about 800.
	args: [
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
