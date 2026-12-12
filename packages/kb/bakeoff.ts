// The OCR bake-off (docs/decisions/open-questions.md): runs each OCR
// candidate on a folder of page images and ranks them by character error
// rate against a text file of what each page says, and by time per page.
//
//   pnpm --filter @yaa/kb bakeoff <folder> [models folder]
//
// The folder holds pages as PNG or JPEG, each beside a `.txt` of the same
// name with its text. Each model's answers go to `<folder>/out/<model>/`.
// Models download into the models folder, `~/.cache/yaa-kb-models` by
// default, which a second run reuses.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, extname, join } from "node:path";
import { pageImage } from "./lib/extract/page-image.ts";
import { OCR_CANDIDATES, runtimeFor } from "./lib/models/catalog.ts";
import { download } from "./lib/models/download.ts";
import { createLlamaServer } from "./lib/models/llama-server.ts";
import { characterErrorRate, ocrBlocks } from "./lib/ocr.ts";

const [folder, modelsDir = join(homedir(), ".cache", "yaa-kb-models")] =
	process.argv.slice(2);
if (folder === undefined) {
	console.error("Usage: bakeoff <folder of pages> [models folder]");
	process.exit(1);
}

const pages = readdirSync(folder)
	.filter((name) =>
		[".png", ".jpg", ".jpeg"].includes(extname(name).toLowerCase()),
	)
	.sort()
	.map((name) => {
		const stem = basename(name, extname(name));
		return {
			stem,
			bytes: readFileSync(join(folder, name)),
			truth: readFileSync(join(folder, `${stem}.txt`), "utf8"),
		};
	});
if (pages.length === 0) throw new Error(`No PNG or JPEG pages in ${folder}`);

const signal = new AbortController().signal;
const fetched = async (
	artifact: Parameters<typeof download>[0]["artifact"],
) => {
	let shown = -1;
	return download({
		artifact,
		dir: modelsDir,
		fetch,
		signal,
		onProgress: (received) => {
			const percent = Math.floor((received / artifact.bytes) * 100);
			if (percent >= shown + 10) {
				shown = percent;
				console.log(`  ${artifact.name}: ${percent}%`);
			}
		},
	});
};

const runtime = runtimeFor(process.platform, process.arch);
const program = join(await fetched(runtime), runtime.program);
const rows: string[][] = [];
for (const model of OCR_CANDIDATES) {
	console.log(`${model.name}: downloading what is missing`);
	const weights = await fetched(model.weights);
	const projector =
		model.projector === null ? null : await fetched(model.projector);
	const server = createLlamaServer({
		program,
		args: model.args({ weights, projector }),
		idleMs: 60_000,
	});
	const out = join(folder, "out", model.id);
	mkdirSync(out, { recursive: true });
	const rates: number[] = [];
	const seconds: number[] = [];
	try {
		// The first request loads the model; it is not timed.
		const [first] = pages;
		if (first !== undefined) {
			await server.read(await pageImage("image", first.bytes, 1), model.prompt);
		}
		for (const page of pages) {
			const png = await pageImage("image", page.bytes, 1);
			const started = performance.now();
			const answer = await server.read(png, model.prompt);
			seconds.push((performance.now() - started) / 1000);
			writeFileSync(join(out, `${page.stem}.txt`), answer);
			const text = ocrBlocks(model.output, answer)
				.map((block) => block.text)
				.join("\n");
			const rate = characterErrorRate(text, page.truth);
			rates.push(rate);
			console.log(`  ${page.stem}: CER ${(rate * 100).toFixed(1)}%`);
		}
	} finally {
		server.stop();
	}
	const mean = rates.reduce((sum, rate) => sum + rate, 0) / rates.length;
	const median =
		seconds.toSorted((a, b) => a - b)[Math.floor(seconds.length / 2)] ?? 0;
	rows.push([
		model.name,
		`${(mean * 100).toFixed(1)}%`,
		`${median.toFixed(1)} s`,
	]);
}

console.log(`\n${pages.length} pages`);
console.log("| Model | Mean CER | Median per page |\n| --- | --- | --- |");
for (const row of rows) console.log(`| ${row.join(" | ")} |`);
